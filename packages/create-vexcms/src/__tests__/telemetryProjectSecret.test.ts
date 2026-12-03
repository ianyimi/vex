import { describe, expect, it } from 'vitest';
import fs from 'fs-extra';
import path from 'path';

const templatesDir = process.env.VEX_TEMPLATES_DIR_OVERRIDE
  ? path.resolve(process.env.VEX_TEMPLATES_DIR_OVERRIDE)
  : path.resolve(import.meta.dirname, '../../templates');

describe('template package.json files', () => {
  it('base-nextjs never ships a vexcms.projectId', () => {
    const packageJsonPath = path.join(templatesDir, 'base-nextjs', 'package.json');
    const packageJson = fs.readJsonSync(packageJsonPath) as { vexcms?: { projectId?: string } };

    expect(packageJson.vexcms?.projectId).toBeUndefined();
  });
});
