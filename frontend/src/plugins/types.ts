export interface Contribution {
  id: string;
  /** A key in the plugin's ja.json and en.json. */
  label: string;
}

export interface PluginFile {
  manifest: {
    id: string;
    version: string;
    apiVersion: 1;
    permissions: 'edit-design'[];
    exports: Contribution[];
    commands: Contribution[];
    marks: Contribution[];
    views: Contribution[];
    panel: boolean;
  };
  locales: Record<'ja' | 'en', Record<string, string>>;
  code: string;
}

export interface Plugin extends PluginFile {
  enabled: boolean;
}

export function pluginText(plugin: PluginFile, key: string, language: string): string {
  return plugin.locales[language === 'ja' ? 'ja' : 'en'][key];
}
