import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { extname, resolve } from 'node:path';
import {
  MAX_MULTIMODAL_BUFFER_BYTES,
  validateMediaBuffer,
} from '../src/services/multimodal/limits';
import type { MultimodalProcessResponse } from '../src/types/multimodal';

type SourceKind = 'audio' | 'image' | 'pdf';

interface DetectedFileInfo {
  kind: SourceKind;
  mimeType: string;
}

interface CliOptions {
  filePath?: string;
  runAll: boolean;
  typeOverride?: SourceKind;
  dryRun: boolean;
  verbose: boolean;
  showHelp: boolean;
}

const DEFAULT_FIXTURES_DIR = resolve(process.cwd(), 'tests/fixtures/multimodal');

const EXTENSION_MAP: Record<string, DetectedFileInfo> = {
  '.ogg': { kind: 'audio', mimeType: 'audio/ogg' },
  '.oga': { kind: 'audio', mimeType: 'audio/ogg' },
  '.opus': { kind: 'audio', mimeType: 'audio/ogg' },
  '.mp3': { kind: 'audio', mimeType: 'audio/mpeg' },
  '.wav': { kind: 'audio', mimeType: 'audio/wav' },
  '.m4a': { kind: 'audio', mimeType: 'audio/mp4' },
  '.jpg': { kind: 'image', mimeType: 'image/jpeg' },
  '.jpeg': { kind: 'image', mimeType: 'image/jpeg' },
  '.png': { kind: 'image', mimeType: 'image/png' },
  '.webp': { kind: 'image', mimeType: 'image/webp' },
  '.pdf': { kind: 'pdf', mimeType: 'application/pdf' },
};

const CLASSIFICATION_LABELS: Record<string, string> = {
  '50': '50 (Mitad y Mitad)',
  '100': '100 (Pagaste por el otro)',
  '-100': '-100 (Te pagaron)',
  '0': '0 (Personal)',
};

function printHelp(): void {
  console.log(`
============================================================
  AGYKE MULTIMODAL TEST RUNNER (CLI Local Test-First)
============================================================

Uso:
  npm run test:multimodal -- --file <ruta-del-archivo> [opciones]
  npm run test:multimodal -- --all [--dry-run] [--verbose]

Opciones:
  --file <ruta>         Archivo local de audio, imagen o PDF a analizar
  --all                 Ejecuta sobre todos los fixtures en tests/fixtures/multimodal/
  --type <tipo>         Forzar parser: audio | image | pdf
  --dry-run             Valida existencia, MIME y límite de 10 MB sin llamar a Gemini
  --verbose             Imprime debugLogs y respuesta cruda de Gemini
  --help, -h            Muestra esta ayuda

Ejemplos:
  npm run test:multimodal -- --all --dry-run
  npm run test:multimodal -- --file tests/fixtures/multimodal/factura_sample.pdf
  npm run test:multimodal -- --file tests/fixtures/multimodal/ticket_sample.jpg --verbose
`);
}

function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
    runAll: false,
    dryRun: false,
    verbose: false,
    showHelp: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      options.showHelp = true;
    } else if (arg === '--all') {
      options.runAll = true;
    } else if (arg === '--dry-run') {
      options.dryRun = true;
    } else if (arg === '--verbose' || arg === '-v') {
      options.verbose = true;
    } else if (arg === '--file' || arg === '-f') {
      options.filePath = argv[i + 1];
      i += 1;
    } else if (arg === '--type' || arg === '-t') {
      const value = argv[i + 1];
      if (value === 'audio' || value === 'image' || value === 'pdf') {
        options.typeOverride = value;
      } else {
        throw new Error(`Tipo inválido "${value ?? ''}". Valores válidos: audio | image | pdf.`);
      }
      i += 1;
    } else if (!arg.startsWith('-') && !options.filePath) {
      options.filePath = arg;
    }
  }

  return options;
}

function detectFileInfo(filePath: string, typeOverride?: SourceKind): DetectedFileInfo {
  const ext = extname(filePath).toLowerCase();
  const detected = EXTENSION_MAP[ext];

  if (typeOverride) {
    const fallbackMime =
      typeOverride === 'audio'
        ? 'audio/ogg'
        : typeOverride === 'image'
          ? 'image/jpeg'
          : 'application/pdf';
    return {
      kind: typeOverride,
      mimeType: detected?.mimeType ?? fallbackMime,
    };
  }

  if (!detected) {
    throw new Error(
      `Extensión no soportada "${ext || '(sin extensión)'}". Usá --type audio|image|pdf o una extensión soportada (${Object.keys(EXTENSION_MAP).join(', ')}).`
    );
  }

  return detected;
}

function formatSize(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }
  return `${(bytes / 1024).toFixed(1)} KB`;
}

function formatARS(amount: number): string {
  return new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: 'ARS',
    minimumFractionDigits: 2,
  }).format(amount);
}

async function loadEnvIfAvailable(): Promise<void> {
  try {
    await import('dotenv/config');
  } catch {
    // Entorno sin dotenv instalado (ej. ejecución offline --dry-run)
  }
}

async function runSingleFile(
  filePath: string,
  options: CliOptions
): Promise<boolean> {
  const absolutePath = resolve(process.cwd(), filePath);

  console.log('============================================================');
  console.log('🧪 AGYKE MULTIMODAL TEST RUNNER');
  console.log('============================================================');

  if (!existsSync(absolutePath)) {
    console.error(`❌ Archivo no encontrado: ${absolutePath}`);
    return false;
  }

  const info = detectFileInfo(absolutePath, options.typeOverride);
  const buffer = readFileSync(absolutePath);
  const validation = validateMediaBuffer(buffer, info.kind);

  console.log(`📁 Archivo: ${filePath}`);
  console.log(`📦 Tamaño: ${formatSize(buffer.length)} (límite: ${formatSize(MAX_MULTIMODAL_BUFFER_BYTES)})`);
  console.log(`🏷️ MimeType Detectado: ${info.mimeType} (parser: ${info.kind})`);

  if (!validation.valid) {
    console.error(`❌ Validación fallida: ${validation.error}`);
    console.log('============================================================\n');
    return false;
  }

  if (options.dryRun) {
    console.log('------------------------------------------------------------');
    console.log('✅ Dry-Run OK: Archivo legible, MIME soportado y dentro del límite de memoria.');
    console.log('============================================================\n');
    return true;
  }

  await loadEnvIfAvailable();
  console.log('⏱️ Llamando a Gemini (cadena de resiliencia multimodelo)...');

  let response: MultimodalProcessResponse;
  if (info.kind === 'audio') {
    const { parseAudioMessage } = await import('../src/services/multimodal/audio-parser');
    response = await parseAudioMessage(buffer, info.mimeType);
  } else if (info.kind === 'image') {
    const { parseReceiptImage } = await import('../src/services/multimodal/receipt-parser');
    response = await parseReceiptImage(buffer, info.mimeType);
  } else {
    const { parsePdfDocument } = await import('../src/services/multimodal/pdf-parser');
    response = await parsePdfDocument(buffer, info.mimeType);
  }

  console.log('------------------------------------------------------------');
  if (!response.success || !response.draft) {
    console.error(`❌ Inferencia Fallida (${response.executionTimeMs} ms): ${response.error ?? 'Error desconocido'}`);
    if (options.verbose && response.debugLogs?.length) {
      console.log('--- Debug Logs ---');
      for (const line of response.debugLogs) {
        console.log(line);
      }
    }
    console.log('============================================================\n');
    return false;
  }

  const draft = response.draft;
  console.log(`✅ Inferencia Exitosa en ${response.executionTimeMs} ms`);
  console.log('------------------------------------------------------------');
  console.log(`🗣️ Transcripción / Resumen: ${draft.raw_transcription ?? '(sin transcripción)'}`);
  console.log(`💰 Monto Extraído: ${formatARS(draft.amount)} (${draft.amount})`);
  console.log(`🏷️ Concepto: ${draft.concept}`);
  console.log(
    `⚖️ Clasificación Sugerida: ${
      draft.suggested_classification
        ? CLASSIFICATION_LABELS[draft.suggested_classification] ?? draft.suggested_classification
        : 'null (requiere selección manual)'
    }`
  );
  console.log(`👤 Pagador Sugerido: ${draft.payer_hint ?? 'null'}`);
  console.log(`🎯 Certeza (Confidence): ${(draft.confidence * 100).toFixed(0)}% (${draft.confidence})`);
  console.log('------------------------------------------------------------');
  console.log('📄 JSON Canónico Resultante:');
  console.log(JSON.stringify(draft, null, 2));

  if (options.verbose) {
    if (response.debugLogs?.length) {
      console.log('------------------------------------------------------------');
      console.log('🪵 Debug Logs:');
      for (const line of response.debugLogs) {
        console.log(`  ${line}`);
      }
    }
    if (response.rawResponse) {
      console.log('------------------------------------------------------------');
      console.log('🔎 Raw Response:');
      console.log(response.rawResponse);
    }
  }

  console.log('============================================================\n');
  return true;
}

async function main(): Promise<void> {
  try {
    const options = parseArgs(process.argv.slice(2));

    if (options.showHelp || (!options.filePath && !options.runAll)) {
      printHelp();
      process.exit(options.showHelp ? 0 : 1);
    }

    const targets: string[] = [];

    if (options.runAll) {
      if (!existsSync(DEFAULT_FIXTURES_DIR)) {
        console.error(`❌ Carpeta de fixtures no encontrada: ${DEFAULT_FIXTURES_DIR}`);
        process.exit(1);
      }
      const files = readdirSync(DEFAULT_FIXTURES_DIR)
        .filter((name) => Boolean(EXTENSION_MAP[extname(name).toLowerCase()]))
        .sort();

      if (files.length === 0) {
        console.error(`❌ No se encontraron fixtures soportados en ${DEFAULT_FIXTURES_DIR}`);
        process.exit(1);
      }
      for (const file of files) {
        targets.push(`tests/fixtures/multimodal/${file}`);
      }
    } else if (options.filePath) {
      targets.push(options.filePath);
    }

    let allOk = true;
    for (const target of targets) {
      const ok = await runSingleFile(target, options);
      if (!ok) {
        allOk = false;
      }
    }

    if (!allOk) {
      process.exit(1);
    }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`❌ Error CLI: ${message}`);
    process.exit(1);
  }
}

void main();
