import { mkdtempDisposable } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const root = path.resolve(import.meta.dirname, '..');
export const backend = path.join(root, 'backend');
export const apiRequire = createRequire(path.join(backend, 'package.json'));
export const express = apiRequire('express');
const frontend = path.join(root, 'frontend');
const uiRequire = createRequire(path.join(frontend, 'package.json'));
const { build } = await import(pathToFileURL(uiRequire.resolve('vite')).href);

// Each run has its own disposable build, isolated from production and other previews.
export async function buildWeb(app) {
  const output = await mkdtempDisposable(path.join(tmpdir(), 'folio-web-'));
  try {
    await build({
      root: frontend,
      logLevel: 'warn',
      envDir: false,
      build: { outDir: output.path, emptyOutDir: false }
    });
    app.use(express.static(output.path));
    return output;
  } catch (error) {
    await output.remove();
    throw error;
  }
}

export async function launchBrowser() {
  const { chromium } = await import('playwright-core');
  return chromium.launch(
    process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }
  );
}
