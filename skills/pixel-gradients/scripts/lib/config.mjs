// Load pixel-gradients config files in JSON, CommonJS or ESM form.
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export async function loadConfigFile(file) {
  const abs = resolve(file);
  if (!existsSync(abs)) throw new Error(`Config file not found: ${file}`);
  let data;
  if (abs.toLowerCase().endsWith('.json')) {
    data = JSON.parse(readFileSync(abs, 'utf8'));
  } else {
    const mod = await import(pathToFileURL(abs).href + `?t=${Date.now()}`);
    data = mod.default !== undefined ? mod.default : mod;
  }
  if (Array.isArray(data)) return data;
  if (data && Array.isArray(data.configs)) return data.configs;
  if (data && Array.isArray(data.examples)) return data.examples;
  if (data && Array.isArray(data.plates)) return data.plates;
  if (data && data.default !== undefined) return Array.isArray(data.default) ? data.default : [data.default];
  return [data];
}

export function configLabel(config, index, fallback = 'piece') {
  if (config && (config.name || config.id)) return String(config.name || config.id);
  const form = config && config.form ? String(config.form) : 'unknown';
  return `${fallback}-${index + 1} (${form})`;
}
