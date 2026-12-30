import { describe, expect, it, vi } from "vitest";

import { prepareMonaco } from "@/features/editor/_internal/components/prepare-monaco";
import { EDITOR_THEMES } from "@/features/editor/_internal/domain/preferences";

// Like Monaco's own defaults of a language: the setter replaces the settings.
function languageDefaults() {
  const defaults = {
    modeConfiguration: { completionItems: true, diagnostics: true },
    setModeConfiguration: vi.fn((next: typeof defaults.modeConfiguration) => {
      defaults.modeConfiguration = next;
    }),
  };
  return defaults;
}

function fakeMonaco() {
  const languages = {
    typescriptDefaults: languageDefaults(),
    javascriptDefaults: languageDefaults(),
    jsonDefaults: languageDefaults(),
    cssDefaults: languageDefaults(),
    scssDefaults: languageDefaults(),
    lessDefaults: languageDefaults(),
  };
  const defineTheme = vi.fn();
  const monaco = {
    editor: { defineTheme },
    typescript: languages,
    json: languages,
    css: languages,
  };
  return {
    monaco: monaco as unknown as Parameters<typeof prepareMonaco>[0],
    languages: Object.entries(languages),
    defineTheme,
  };
}

describe("prepareMonaco", () => {
  it("defines the themes of the preferences", () => {
    const { monaco, defineTheme } = fakeMonaco();

    prepareMonaco(monaco);

    expect(defineTheme).toHaveBeenCalledTimes(EDITOR_THEMES.length);
  });

  it("checks no fragment in any language and keeps the suggestions", () => {
    const { monaco, languages } = fakeMonaco();

    prepareMonaco(monaco);

    for (const [name, { modeConfiguration }] of languages) {
      expect(modeConfiguration, name).toMatchObject({
        completionItems: true,
        diagnostics: false,
      });
    }
  });

  it("looks up no definition in TypeScript and JavaScript", () => {
    const { monaco, languages } = fakeMonaco();

    prepareMonaco(monaco);

    for (const [name, { modeConfiguration }] of languages.slice(0, 2)) {
      expect(modeConfiguration, name).toMatchObject({ definitions: false });
    }
  });

  it("leaves the languages alone for a second editor, whose worker may run", () => {
    const { monaco, languages } = fakeMonaco();

    prepareMonaco(monaco);
    prepareMonaco(monaco);

    for (const [name, { setModeConfiguration }] of languages) {
      expect(setModeConfiguration, name).toHaveBeenCalledOnce();
    }
  });
});
