import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { AiHintLevel, AiMentorMode } from '@abhyas/shared-types';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  decryptSecret,
  encryptSecret,
  validateSafeExternalEndpoint,
} from '../common/crypto.util.js';

@Injectable()
export class IntegrationsService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async listSettings(userId: string) {
    const rows = await this.prisma.integrationSetting.findMany({ where: { userId } });
    return rows.map((r) => ({
      provider: r.provider,
      enabled: r.enabled,
      config: JSON.parse(r.configJson),
      hasSecret: Boolean(r.encryptedSecrets),
      lastStatus: r.lastStatus,
      lastTestedAt: r.lastTestedAt,
      updatedAt: r.updatedAt,
    }));
  }

  async saveIntegration(
    userId: string,
    provider: 'AI_MENTOR' | 'GITHUB_SYNC' | 'CODE_RUNNER',
    input: { enabled: boolean; config: Record<string, unknown>; secret?: string },
  ) {
    if (provider === 'AI_MENTOR' && typeof input.config.endpoint === 'string' && input.config.endpoint) {
      const check = validateSafeExternalEndpoint(
        input.config.endpoint,
        process.env.AI_ALLOW_LOCALHOST !== 'false',
      );
      if (!check.safe) {
        throw new BadRequestException(`Unsafe AI endpoint blocked: ${check.reason}`);
      }
    }

    const existing = await this.prisma.integrationSetting.findUnique({
      where: { userId_provider: { userId, provider } },
    });

    const encryptedSecrets =
      input.secret && input.secret.trim().length > 0
        ? encryptSecret(input.secret.trim())
        : existing?.encryptedSecrets ?? null;

    const saved = await this.prisma.integrationSetting.upsert({
      where: { userId_provider: { userId, provider } },
      update: {
        enabled: input.enabled,
        configJson: JSON.stringify(input.config),
        encryptedSecrets,
      },
      create: {
        userId,
        provider,
        enabled: input.enabled,
        configJson: JSON.stringify(input.config),
        encryptedSecrets,
      },
    });

    return {
      provider: saved.provider,
      enabled: saved.enabled,
      config: JSON.parse(saved.configJson),
      hasSecret: Boolean(saved.encryptedSecrets),
    };
  }

  async testAiConnection(userId: string) {
    const setting = await this.prisma.integrationSetting.findUnique({
      where: { userId_provider: { userId, provider: 'AI_MENTOR' } },
    });
    if (!setting || !setting.enabled) {
      return { ok: false, message: 'AI Mentor is currently disabled.' };
    }
    const cfg = JSON.parse(setting.configJson) as {
      provider?: string;
      endpoint?: string;
      model?: string;
      timeoutMs?: number;
    };
    const check = validateSafeExternalEndpoint(
      cfg.endpoint || '',
      process.env.AI_ALLOW_LOCALHOST !== 'false',
    );
    if (!check.safe) {
      return { ok: false, message: check.reason };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), cfg.timeoutMs || 5000);
    try {
      const base = cfg.endpoint!.replace(/\/$/, '');
      const testUrl = cfg.provider === 'ollama' ? `${base}/api/tags` : `${base}/models`;
      const headers: Record<string, string> = {};
      if (setting.encryptedSecrets) {
        headers.Authorization = `Bearer ${decryptSecret(setting.encryptedSecrets)}`;
      }
      const resp = await fetch(testUrl, { headers, signal: controller.signal });
      const ok = resp.ok;
      await this.prisma.integrationSetting.update({
        where: { id: setting.id },
        data: {
          lastStatus: ok ? 'CONNECTED' : `HTTP_${resp.status}`,
          lastTestedAt: new Date(),
        },
      });
      return {
        ok,
        status: resp.status,
        message: ok ? 'Connection succeeded.' : `Provider returned HTTP ${resp.status}`,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Connection failed.';
      await this.prisma.integrationSetting.update({
        where: { id: setting.id },
        data: { lastStatus: 'FAILED', lastTestedAt: new Date() },
      });
      return { ok: false, message: msg };
    } finally {
      clearTimeout(timer);
    }
  }

  async requestAiMentor(
    userId: string,
    input: {
      mode: AiMentorMode;
      hintLevel?: AiHintLevel;
      problemTitle: string;
      userCode?: string;
      question?: string;
    },
  ) {
    const setting = await this.prisma.integrationSetting.findUnique({
      where: { userId_provider: { userId, provider: 'AI_MENTOR' } },
    });
    if (!setting || !setting.enabled) {
      return {
        enabled: false,
        aiGenerated: false,
        message:
          'AI Mentor is disabled. Enable and configure Ollama or an OpenAI-compatible provider in Settings -> Integrations.',
      };
    }

    const cfg = JSON.parse(setting.configJson) as {
      provider?: string;
      endpoint?: string;
      model?: string;
      timeoutMs?: number;
      allowCloud?: boolean;
    };
    const check = validateSafeExternalEndpoint(
      cfg.endpoint || '',
      process.env.AI_ALLOW_LOCALHOST !== 'false',
    );
    if (!check.safe) {
      throw new BadRequestException(check.reason);
    }
    const isLocal = ['localhost', '127.0.0.1', 'ollama'].includes(check.url!.hostname.toLowerCase());
    if (!isLocal && !cfg.allowCloud) {
      throw new BadRequestException(
        'Cloud AI transmission requires explicit opt-in in Settings -> Integrations.',
      );
    }

    const levelInstructions: Record<number, string> = {
      1: 'Level 1: Clarify problem constraints and edge cases only. Do NOT give algorithm or code.',
      2: 'Level 2: Reveal one small useful observation or invariant only. Do NOT name the full solution.',
      3: 'Level 3: Suggest the candidate algorithmic pattern and why. Do NOT write code.',
      4: 'Level 4: Explain the step-by-step algorithm structure without giving complete code.',
      5: 'Level 5: Provide concise pseudocode only.',
      6: 'Level 6: User explicitly requested full solution walkthrough and clean code.',
    };

    const systemPrompt = [
      'You are Abhyas AI Mentor for a senior software engineer preparing for DSA interviews.',
      'Default behavior is Socratic guidance rather than spoiling the solution.',
      `Mode: ${input.mode}.`,
      levelInstructions[input.hintLevel ?? 1],
    ].join(' ');

    const userPrompt = `Problem: ${input.problemTitle}\nQuestion: ${input.question || 'Guide me on the next step.'}\n${
      input.userCode ? `Current Code:\n${input.userCode.slice(0, 4000)}` : ''
    }`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), cfg.timeoutMs || 15000);
    try {
      const base = cfg.endpoint!.replace(/\/$/, '');
      const headers: Record<string, string> = { 'content-type': 'application/json' };
      if (setting.encryptedSecrets) {
        headers.Authorization = `Bearer ${decryptSecret(setting.encryptedSecrets)}`;
      }

      const url = cfg.provider === 'ollama' ? `${base}/api/chat` : `${base}/chat/completions`;
      const body =
        cfg.provider === 'ollama'
          ? {
              model: cfg.model || 'qwen2.5-coder:7b',
              stream: false,
              messages: [
                { role: 'system', content: systemPrompt },
                { role: 'user', content: userPrompt },
              ],
            }
          : {
              model: cfg.model || 'gpt-4o-mini',
              messages: [
                { role: 'system', content: systemPrompt },
                { role: 'user', content: userPrompt },
              ],
            };

      const resp = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      if (!resp.ok) {
        return { enabled: true, ok: false, message: `AI provider returned HTTP ${resp.status}` };
      }
      const json = (await resp.json()) as {
        message?: { content?: string };
        choices?: Array<{ message?: { content?: string } }>;
      };
      const content =
        json.message?.content || json.choices?.[0]?.message?.content || 'No response generated.';

      return {
        enabled: true,
        ok: true,
        aiGenerated: true,
        verificationStatus: 'UNVERIFIED_AI_SUGGESTION',
        hintLevel: input.hintLevel ?? 1,
        content,
      };
    } catch (err) {
      return {
        enabled: true,
        ok: false,
        message: err instanceof Error ? err.message : 'AI request timed out.',
      };
    } finally {
      clearTimeout(timer);
    }
  }

  async syncSolutionsToGitHub(userId: string) {
    const setting = await this.prisma.integrationSetting.findUnique({
      where: { userId_provider: { userId, provider: 'GITHUB_SYNC' } },
    });
    if (!setting || !setting.enabled) {
      return { synced: false, message: 'GitHub sync is disabled.' };
    }
    const cfg = JSON.parse(setting.configJson) as {
      owner?: string;
      repo?: string;
      branch?: string;
    };
    if (!cfg.owner || !cfg.repo || !setting.encryptedSecrets) {
      return { synced: false, message: 'GitHub owner, repository, and token are required.' };
    }

    const token = decryptSecret(setting.encryptedSecrets);
    const solutions = await this.prisma.solution.findMany({
      where: { userId },
      include: {
        problem: { include: { primaryPattern: true } },
      },
    });

    if (solutions.length === 0) {
      return { synced: true, filesUpdated: 0, message: 'No saved solutions to sync (no empty commits created).' };
    }

    let filesUpdated = 0;
    const branch = cfg.branch || 'main';

    for (const sol of solutions) {
      const patternFolder = sol.problem.primaryPattern?.slug || 'general';
      const ext = sol.language === 'python' ? 'py' : sol.language === 'javascript' ? 'js' : 'ts';
      const filePath = `solutions/${patternFolder}/${sol.problem.slug}.${ext}`;
      const header = [
        `/*`,
        ` * Problem: ${sol.problem.canonicalTitle}`,
        ` * Difficulty: ${sol.problem.difficulty}`,
        ` * Pattern: ${sol.problem.primaryPattern?.title ?? 'Unassigned'}`,
        sol.timeComplexity ? ` * Time: ${sol.timeComplexity}` : null,
        sol.spaceComplexity ? ` * Space: ${sol.spaceComplexity}` : null,
        sol.explanation ? ` * Explanation: ${sol.explanation}` : null,
        ` */`,
      ]
        .filter(Boolean)
        .join('\n');

      const fullContent = `${header}\n\n${sol.code}\n`;
      const encoded = Buffer.from(fullContent, 'utf8').toString('base64');
      const apiUrl = `https://api.github.com/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}/contents/${filePath}`;

      const getResp = await fetch(`${apiUrl}?ref=${encodeURIComponent(branch)}`, {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/vnd.github+json',
        },
      });

      let existingSha: string | undefined;
      if (getResp.ok) {
        const existingJson = (await getResp.json()) as { sha?: string; content?: string };
        existingSha = existingJson.sha;
        const remoteNormalized = (existingJson.content || '').replace(/\n/g, '');
        if (remoteNormalized === encoded) {
          continue; // Avoid duplicate commits when content is unchanged!
        }
      }

      const putResp = await fetch(apiUrl, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/vnd.github+json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          message: `abhyas: sync ${sol.problem.slug}.${ext}`,
          content: encoded,
          branch,
          ...(existingSha ? { sha: existingSha } : {}),
        }),
      });

      if (!putResp.ok) {
        const errText = await putResp.text();
        await this.prisma.integrationSetting.update({
          where: { id: setting.id },
          data: { lastStatus: `ERROR_${putResp.status}`, lastTestedAt: new Date() },
        });
        return {
          synced: false,
          filesUpdated,
          message: `GitHub API error (${putResp.status}): ${errText.slice(0, 200)}`,
        };
      }
      filesUpdated += 1;
    }

    await this.prisma.integrationSetting.update({
      where: { id: setting.id },
      data: { lastStatus: `SYNCED_${filesUpdated}_FILES`, lastTestedAt: new Date() },
    });

    return { synced: true, filesUpdated };
  }
}
