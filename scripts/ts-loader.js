import { pathToFileURL } from 'node:url';

const MOCKS = {
  '@supabase/supabase-js': `
    export function createClient() {
      return {
        from: () => ({
          select: () => ({ order: () => Promise.resolve({ data: [], error: null }), maybeSingle: () => Promise.resolve({ data: null, error: null }) }),
          insert: () => Promise.resolve({ error: null }),
          update: () => ({ eq: () => Promise.resolve({ error: null }) })
        })
      };
    }
  `,
  '@google/generative-ai': `
    export const SchemaType = {
      OBJECT: 'OBJECT',
      STRING: 'STRING',
      NUMBER: 'NUMBER',
      BOOLEAN: 'BOOLEAN',
      ARRAY: 'ARRAY'
    };
    export const FunctionCallingMode = {
      AUTO: 'AUTO',
      ANY: 'ANY',
      NONE: 'NONE'
    };
    export class GoogleGenerativeAI {
      constructor() {}
      getGenerativeModel() {
        return {
          generateContent: () => Promise.resolve({ response: { text: () => '{"amount":0,"concept":"Gasto general"}' } }),
          startChat: () => ({
            sendMessage: () => Promise.resolve({ response: { functionCalls: () => [], text: () => '' } })
          })
        };
      }
    }
  `,
  'grammy': `
    export class Context {}
    export class InlineKeyboard {
      constructor() { this.inline_keyboard = [[]]; }
      text(label, data) {
        this.inline_keyboard[this.inline_keyboard.length - 1].push({ text: label, callback_data: data });
        return this;
      }
      url(label, href) {
        this.inline_keyboard[this.inline_keyboard.length - 1].push({ text: label, url: href });
        return this;
      }
      row() {
        this.inline_keyboard.push([]);
        return this;
      }
    }
    export class Keyboard {
      constructor() {
        this.keyboard = [[]];
        this.is_persistent = false;
        this.resize_keyboard = false;
      }
      text(label) {
        this.keyboard[this.keyboard.length - 1].push({ text: label });
        return this;
      }
      row() {
        this.keyboard.push([]);
        return this;
      }
      resized(val = true) {
        this.resize_keyboard = val;
        return this;
      }
      persistent(val = true) {
        this.is_persistent = val;
        return this;
      }
    }
    export class Bot {
      constructor() {}
      use() {}
      command() {}
      on() {}
      catch() {}
      start() {}
    }
    export function webhookCallback() { return () => new Response("OK"); }
  `,
  'dotenv': `
    export default { config: () => ({}) };
    export function config() { return {}; }
  `
};

export async function resolve(specifier, context, nextResolve) {
  if (MOCKS[specifier]) {
    return {
      format: 'module',
      shortCircuit: true,
      url: `mock:${specifier}`
    };
  }

  if (specifier.startsWith('.') || specifier.startsWith('/')) {
    try {
      return await nextResolve(specifier, context);
    } catch (err) {
      for (const ext of ['.ts', '.js', '/index.ts', '/index.js']) {
        try {
          return await nextResolve(specifier + ext, context);
        } catch {}
      }
      throw err;
    }
  }

  try {
    return await nextResolve(specifier, context);
  } catch (err) {
    if (MOCKS[specifier]) {
      return {
        format: 'module',
        shortCircuit: true,
        url: `mock:${specifier}`
      };
    }
    throw err;
  }
}

export async function load(url, context, nextLoad) {
  if (url.startsWith('mock:')) {
    const pkg = url.replace('mock:', '');
    return {
      format: 'module',
      shortCircuit: true,
      source: MOCKS[pkg] || 'export default {};'
    };
  }
  return nextLoad(url, context);
}
