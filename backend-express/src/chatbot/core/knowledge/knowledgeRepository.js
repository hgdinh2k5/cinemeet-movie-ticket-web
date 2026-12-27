import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import YAML from 'yaml';
import { normalizeSimple, tokenize } from '../nlu/textNormalizer.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_RESOURCES_DIR = path.resolve(__dirname, '../../resources');

export class KnowledgeRepository {
  constructor(resourcesDir = DEFAULT_RESOURCES_DIR) {
    this.resourcesDir = resourcesDir;
    this.profile = null;
    this.entitiesConfig = null;
    this.intentsConfig = null;
    this.knowledgeSections = [];
    this.faqEntries = [];
    this.systemEntriesMap = new Map();
    this.registeredActions = new Set();
    this.loadAll();
  }

  loadAll() {
    this.profile = this.#readYaml('profile.yml');
    this.entitiesConfig = this.#readYaml('entities.yml');
    this.intentsConfig = this.#readYaml('intents.yml');

    const actions = this.intentsConfig?.registered_actions || [];
    if (!Array.isArray(actions) || actions.length === 0) {
      throw new Error('intents.yml thiếu danh sách registered_actions');
    }
    this.registeredActions = new Set(actions);

    this.knowledgeSections = this.#loadKnowledge('knowledge.md');
    const { faqEntries, systemEntriesMap } = this.#loadFaq('faq.json');
    this.faqEntries = faqEntries;
    this.systemEntriesMap = systemEntriesMap;
  }

  #readText(filename) {
    const fullPath = path.join(this.resourcesDir, filename);
    if (!fs.existsSync(fullPath)) {
      throw new Error(`Thiếu file resource bắt buộc: ${fullPath}`);
    }
    const content = fs.readFileSync(fullPath, 'utf-8');
    if (!content || !content.trim()) {
      throw new Error(`File resource rỗng: ${fullPath}`);
    }
    return content;
  }

  #readYaml(filename) {
    const raw = this.#readText(filename);
    const parsed = YAML.parse(raw);
    if (!parsed || typeof parsed !== 'object') {
      throw new Error(`File YAML không hợp lệ: ${filename}`);
    }
    return parsed;
  }

  #loadKnowledge(filename) {
    const raw = this.#readText(filename);
    const blocks = raw.split(/^##\s+/m).map((b) => b.trim()).filter(Boolean);
    if (blocks.length === 0) {
      throw new Error(`${filename} không có section nào bắt đầu bằng "## "`);
    }

    const sections = blocks.map((block, index) => {
      const newlineIdx = block.indexOf('\n');
      const headerLine = newlineIdx >= 0 ? block.slice(0, newlineIdx).trim() : block.trim();
      const body = newlineIdx >= 0 ? block.slice(newlineIdx + 1).trim() : '';

      const parts = headerLine.split('|').map((p) => p.trim());
      if (parts.length !== 3 || parts.some((p) => !p)) {
        throw new Error(
          `${filename} section #${index + 1} sai định dạng header (cần "TOPIC | Nguồn | ROLE1 ROLE2"): "${headerLine}"`
        );
      }
      if (!body) {
        throw new Error(`${filename} section "${parts[0]}" có nội dung rỗng`);
      }

      const roles = parts[2].split(/\s+/).filter(Boolean).map((r) => r.toUpperCase());
      return {
        topic: parts[0].toUpperCase(),
        source: parts[1],
        roles,
        content: body,
        normalizedTokens: new Set(tokenize(`${parts[0]} ${body}`)),
      };
    });

    if (!sections.some((s) => s.topic === 'LIMITS')) {
      throw new Error(`${filename} bắt buộc phải có section LIMITS`);
    }

    return sections;
  }

  #loadFaq(filename) {
    const raw = this.#readText(filename);
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch (err) {
      throw new Error(`${filename} không phải JSON hợp lệ: ${err.message}`);
    }

    if (!Array.isArray(parsed.entries)) {
      throw new Error(`${filename} thiếu mảng entries`);
    }

    const faqEntries = [];
    const systemEntriesMap = new Map();

    for (const entry of parsed.entries) {
      if (!entry?.id || !entry?.answer) {
        throw new Error(`${filename} có entry thiếu id hoặc answer`);
      }
      if (entry.status !== 'approved') continue;

      if (entry.action?.type && !this.registeredActions.has(entry.action.type)) {
        throw new Error(
          `${filename} entry "${entry.id}" dùng action.type chưa đăng ký: "${entry.action.type}"`
        );
      }

      if (entry.id.startsWith('SYS_')) {
        systemEntriesMap.set(entry.id.replace(/^SYS_/, ''), entry.answer);
        systemEntriesMap.set(entry.id, entry);
      } else {
        faqEntries.push({
          ...entry,
          normalizedAliases: (entry.aliases || []).map((a) => normalizeSimple(a)).filter(Boolean),
        });
      }
    }

    return { faqEntries, systemEntriesMap };
  }

  getSystemText(key) {
    const val = this.systemEntriesMap.get(key);
    return typeof val === 'string' ? val : val?.answer || '';
  }

  getSystemEntry(id) {
    const fullId = id.startsWith('SYS_') ? id : `SYS_${id}`;
    const entry = this.systemEntriesMap.get(fullId);
    if (entry && typeof entry === 'object') return entry;
    return { id: fullId, answer: this.getSystemText(fullId.replace(/^SYS_/, '')), action: null, source: 'System template' };
  }

  getSystemTextMap() {
    const out = {};
    for (const [k, v] of this.systemEntriesMap.entries()) {
      if (!k.startsWith('SYS_') && typeof v === 'string') {
        out[k] = v;
      }
    }
    return out;
  }

  getSuggestions(role) {
    const list = this.profile?.suggestions?.[role] || this.profile?.suggestions?.GUEST || [];
    return [...list];
  }
}
