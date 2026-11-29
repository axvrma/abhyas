import {
  AfterViewInit,
  Component,
  ElementRef,
  EventEmitter,
  Input,
  OnChanges,
  OnDestroy,
  Output,
  SimpleChanges,
  ViewChild,
  effect,
  inject,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { ThemeService } from '../core/theme.service';

declare global {
  interface Window {
    MonacoEnvironment?: {
      getWorker?: (moduleId: string, label: string) => Worker;
      getWorkerUrl?: (moduleId: string, label: string) => string;
    };
  }
}

@Component({
  selector: 'ab-monaco-editor',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="relative w-full h-full min-h-[280px]">
      @if (loading()) {
        <div class="absolute inset-0 flex items-center justify-center text-xs text-[var(--ab-text-muted)] bg-[var(--ab-bg-canvas)]">
          Loading Monaco Editor...
        </div>
      }
      <div #container class="w-full h-full min-h-[280px]"></div>
    </div>
  `,
})
export class MonacoEditorComponent implements AfterViewInit, OnChanges, OnDestroy {
  private readonly themeService = inject(ThemeService);

  @ViewChild('container', { static: true }) containerRef!: ElementRef<HTMLDivElement>;
  @Input() value = '';
  @Input() language: 'typescript' | 'javascript' | 'python' = 'typescript';
  @Input() readOnly = false;
  @Output() valueChange = new EventEmitter<string>();

  readonly loading = signal<boolean>(true);
  private editor: import('monaco-editor').editor.IStandaloneCodeEditor | null = null;
  private monacoModule: typeof import('monaco-editor') | null = null;
  private ignoreChange = false;

  constructor() {
    effect(() => {
      const theme = this.themeService.resolvedTheme() === 'dark' ? 'vs-dark' : 'vs';
      if (this.monacoModule) {
        this.monacoModule.editor.setTheme(theme);
      }
    });
  }

  async ngAfterViewInit() {
    if (typeof window !== 'undefined' && !window.MonacoEnvironment) {
      window.MonacoEnvironment = {
        getWorker: (_moduleId: string, label: string) => {
          if (label === 'typescript' || label === 'javascript') {
            return new Worker('/assets/monaco/vs/assets/ts.worker-CMbG-7ft.js');
          }
          return new Worker('/assets/monaco/vs/assets/editor.worker-Be8ye1pW.js');
        },
      };
    }

    const monaco = await import('monaco-editor');
    this.monacoModule = monaco;
    const isDark = this.themeService.resolvedTheme() === 'dark';

    this.editor = monaco.editor.create(this.containerRef.nativeElement, {
      value: this.value,
      language: this.language,
      theme: isDark ? 'vs-dark' : 'vs',
      automaticLayout: true,
      minimap: { enabled: false },
      fontSize: 13,
      fontFamily: "'JetBrains Mono', ui-monospace, SFMono-Regular, monospace",
      lineNumbers: 'on',
      scrollBeyondLastLine: false,
      tabSize: 2,
      readOnly: this.readOnly,
      padding: { top: 10, bottom: 10 },
    });

    this.editor.onDidChangeModelContent(() => {
      if (this.ignoreChange || !this.editor) return;
      this.valueChange.emit(this.editor.getValue());
    });

    this.loading.set(false);
  }

  ngOnChanges(changes: SimpleChanges) {
    if (!this.editor || !this.monacoModule) return;

    if (changes['value'] && this.editor.getValue() !== this.value) {
      this.ignoreChange = true;
      this.editor.setValue(this.value);
      this.ignoreChange = false;
    }

    if (changes['language']) {
      const model = this.editor.getModel();
      if (model) {
        this.monacoModule.editor.setModelLanguage(model, this.language);
      }
    }

    if (changes['readOnly']) {
      this.editor.updateOptions({ readOnly: this.readOnly });
    }
  }

  ngOnDestroy() {
    this.editor?.dispose();
  }
}
