import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_PROMPTS_DIR = path.resolve(__dirname, '../../resources/prompts');
const PROMPT_ORDER = ['Definition', 'Task', 'Format', 'Context'];
const VAR_PATTERN = /\$\{([a-zA-Z0-9_.]+)\}/g;

const flattenObject = (obj, prefix = '', out = {}) => {
  if (!obj || typeof obj !== 'object') return out;
  for (const [key, value] of Object.entries(obj)) {
    const nextKey = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      flattenObject(value, nextKey, out);
    } else if (value !== undefined && value !== null && !Array.isArray(value)) {
      out[nextKey] = String(value);
    }
  }
  return out;
};

export class PromptLoader {
  constructor(knowledgeRepository, promptsDir = DEFAULT_PROMPTS_DIR) {
    this.promptsDir = promptsDir;
    this.repo = knowledgeRepository;
    this.staticPrompt = '';
    this.promptVersion = '';
    this.#load();
  }

  #load() {
    const vars = flattenObject(this.repo.profile);
    // Allow shorthand ${conversion_goal} as well as ${project.*}
    if (this.repo.profile?.conversion_goal) {
      vars.conversion_goal = String(this.repo.profile.conversion_goal);
    }
    const sysMap = this.repo.getSystemTextMap();
    for (const [k, v] of Object.entries(sysMap)) {
      vars[`sys.${k}`] = v;
    }

    const parts = [];
    for (const name of PROMPT_ORDER) {
      const fullPath = path.join(this.promptsDir, `${name}.md`);
      if (!fs.existsSync(fullPath)) {
        throw new Error(`Thiếu file prompt bắt buộc: ${fullPath}`);
      }
      const raw = fs.readFileSync(fullPath, 'utf-8');
      const cleaned = raw.replace(/<!--[\s\S]*?-->/g, '').trim();
      if (!cleaned) {
        throw new Error(`File prompt rỗng sau khi loại bỏ chú thích: ${fullPath}`);
      }
      parts.push(cleaned);
    }

    const joined = parts.join('\n\n');
    const resolved = joined.replace(VAR_PATTERN, (_, key) => {
      if (!(key in vars)) {
        throw new Error(`Thiếu biến cấu hình cho prompt: \${${key}}`);
      }
      return vars[key];
    });

    if (resolved.includes('${')) {
      throw new Error('Prompt vẫn còn sót biến ${...} chưa được thay thế');
    }
    if (resolved.includes('{{')) {
      throw new Error('Prompt vẫn còn chứa ô mẫu {{...}} chưa điền nội dung domain');
    }

    this.staticPrompt = resolved.trim();
    this.promptVersion = crypto
      .createHash('sha256')
      .update(this.staticPrompt, 'utf-8')
      .digest('hex')
      .slice(0, 8);
  }

  buildSystemInstruction(runtimeBlock) {
    return `${this.staticPrompt}\n\n${runtimeBlock || ''}`.trim();
  }

  version() {
    return this.promptVersion;
  }
}
