import "client-only";

import type * as MonacoModule from "monaco-editor";

import {
  MONACO_THEME_NAMES,
  MONACO_THEMES,
} from "@/features/editor/_internal/domain/editor-themes";
import { EDITOR_THEMES } from "@/features/editor/_internal/domain/preferences";

// Monaco's own types, never its code: the editor loads from /monaco/. The
// `Monaco` type of @monaco-editor/react is not used, since its import does not
// resolve with this version of monaco-editor and it checks nothing.
type Monaco = typeof MonacoModule;

// An item is a fragment: its imports, its file name and its project are not
// here, so the language services would underline valid code (JSX in a
// TypeScript snippet, comments in a tsconfig.json) and grey it out as unused.
// Suggestions stay on. The setting is one for the whole page and must be made
// before the first text opens in a language: a later change stops the running
// worker of an open editor, so a second editor leaves it alone.
function limitLanguageServices({ typescript, json, css }: Monaco): void {
  for (const defaults of [
    typescript.typescriptDefaults,
    typescript.javascriptDefaults,
  ]) {
    const { modeConfiguration } = defaults;
    if (modeConfiguration.diagnostics === false) continue;
    defaults.setModeConfiguration({
      ...modeConfiguration,
      diagnostics: false,
      // Both would start the TypeScript worker (6.9 MB) for a text that is only
      // read: hints for every text, though none is ever shown, a definition as
      // soon as Ctrl or Cmd goes down over a word, for a copy as well.
      inlayHints: false,
      definitions: false,
    });
  }
  for (const defaults of [
    css.cssDefaults,
    css.scssDefaults,
    css.lessDefaults,
  ]) {
    const { modeConfiguration } = defaults;
    if (modeConfiguration.diagnostics === false) continue;
    defaults.setModeConfiguration({ ...modeConfiguration, diagnostics: false });
  }
  const { jsonDefaults } = json;
  if (jsonDefaults.modeConfiguration.diagnostics === false) return;
  jsonDefaults.setModeConfiguration({
    ...jsonDefaults.modeConfiguration,
    diagnostics: false,
  });
}

/** Runs before an editor is created, for every editor. */
export function prepareMonaco(monaco: Monaco): void {
  for (const theme of EDITOR_THEMES) {
    monaco.editor.defineTheme(MONACO_THEME_NAMES[theme], MONACO_THEMES[theme]);
  }
  limitLanguageServices(monaco);
}
