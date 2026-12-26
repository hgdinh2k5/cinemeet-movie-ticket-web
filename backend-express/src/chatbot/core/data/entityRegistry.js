export class EntityRegistry {
  constructor(knowledgeRepository) {
    const entities = knowledgeRepository.entitiesConfig?.entities || [];
    this.entities = new Map(entities.map((e) => [e.name, e]));
    this.tools = new Map();
    for (const e of entities) {
      if (e.strategy === 'TOOL' && e.tool?.name) {
        this.tools.set(e.tool.name, { entity: e, tool: e.tool });
      }
    }
  }

  getEntity(name) {
    return this.entities.get(name) || null;
  }

  getInjectEntities() {
    return [...this.entities.values()].filter((e) => e.strategy === 'INJECT');
  }

  getToolDefinition(toolName) {
    return this.tools.get(toolName) || null;
  }

  getGeminiFunctionDeclarations() {
    const declarations = [];
    for (const { tool } of this.tools.values()) {
      const properties = {};
      for (const p of tool.params || []) {
        if (p.type === 'int') {
          properties[p.name] = { type: 'INTEGER', description: p.description || p.name };
        } else if (p.type === 'list') {
          properties[p.name] = {
            type: 'ARRAY',
            items: { type: 'STRING' },
            description: p.description || p.name,
          };
        } else {
          properties[p.name] = { type: 'STRING', description: p.description || p.name };
        }
      }
      declarations.push({
        name: tool.name,
        description: tool.description,
        parameters: {
          type: 'OBJECT',
          properties,
          required: tool.required || [],
        },
      });
    }
    return declarations;
  }
}
