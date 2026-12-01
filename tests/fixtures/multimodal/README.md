# Fixtures Locales de Prueba Multimodal (`tests/fixtures/multimodal/`)

Esta carpeta contiene archivos sintéticos livianos y estructuralmente válidos para validar el arnés local de pruebas multimodales (`scripts/test-multimodal.ts`) sin depender de Telegram en vivo ni de Supabase.

## Archivos incluidos

| Archivo | Formato / MIME | Propósito |
| :--- | :--- | :--- |
| `audio_sample.ogg` | `audio/ogg` (Ogg/Opus) | Contenedor Ogg/Opus sintético para validar detección de MIME, límites de buffer y pipeline de `parseAudioMessage`. |
| `ticket_sample.jpg` | `image/jpeg` | Imagen JPEG sintética liviana para validar detección de MIME, límites de buffer y pipeline de `parseReceiptImage`. |
| `factura_sample.pdf` | `application/pdf` (PDF 1.4) | Factura B sintética legible (`SUPERMERCADO COTO C.I.C.S.A. — IMPORTE TOTAL: $ 15.000,00`) para probar extracción OCR/PDF en `parsePdfDocument`. |

## Cómo ejecutar pruebas

```bash
# Validar todos los fixtures en modo dry-run (sin consumir cuota de Gemini)
npm run test:multimodal -- --all --dry-run

# Probar la factura PDF sintética contra Gemini (requiere GEMINI_API_KEY en .env)
npm run test:multimodal -- --file tests/fixtures/multimodal/factura_sample.pdf

# Probar cualquier nota de voz, foto o factura real tuya con logs detallados
npm run test:multimodal -- --file /ruta/a/tu/ticket.jpg --verbose
```
