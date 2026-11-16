# Plan: fuentes de contenido en inglés para Blog/Nutrición

Estado: propuesta para decidir (2026-11-13). Cierra la tarjeta de Trello "Definir fuentes de contenido para Blog/Nutrición en inglés". No hay código escrito todavía.

## Recomendación (corta)

1. **Mismo Firestore, mismas colecciones, campo nuevo `lang: 'es' | 'en'`.** No hace falta una base de datos aparte: la regla actual ya deja leer a cualquier usuario autenticado, y una segunda base duplicaría reglas, índices y scripts sin ganar nada.
2. **Curado a mano, igual que hoy** (`seed-content.js`): resumen propio en 3-5 líneas + cita + link al estudio. Sin importar artículos automáticamente (RSS/scraping).
3. **Fuentes: solo papers de acceso abierto con licencia CC BY, más NIMH (dominio público).**

## Por qué no importar feeds automáticos

- Licencias: copiar texto de blogs o medios es infracción; un resumen propio con cita no.
- Calidad: el contenido actual es de salud. Un feed sin revisar puede meter afirmaciones médicas dudosas en una app para población vulnerable.
- Tono: el blog actual explica "por qué no es falta de voluntad". Un feed genérico no lo mantiene.

## Fuentes candidatas

| Fuente | Licencia | Para qué |
|---|---|---|
| PubMed Central (PMC) | Depende del artículo, mayoría CC BY | Base de casi todo el Blog |
| Frontiers in Psychiatry / Psychology | CC BY | Revisiones recientes de TDAH adulto |
| Cureus, MDPI (Metabolites, Neurolint), PLOS ONE | CC BY | Nutrición, intervenciones |
| NIMH (nimh.nih.gov) | Dominio público; pide citar la fuente, excluye imágenes | Explicaciones generales de TDAH en adultos |

Regla de uso: verificar la licencia de cada artículo en su propia página antes de resumirlo, y citar autores, revista y año en el campo `source`.

## Ojo con Nutrición en inglés

La evidencia sobre suplementos es **mixta**. Ejemplo encontrado: una revisión narrativa de Cureus (2025) no recomienda suplementar omega-3, zinc ni hierro y sí una dieta con verduras y pescado, mientras otras revisiones reportan mejoras leves con omega-3. El contenido en español actual (ver `seed-content.js`, campo `nutrients`) hay que revisarlo con el mismo criterio antes de espejarlo: redactar en términos de "la evidencia es mixta" y no de "tomá X".

## Cambios de código necesarios (cuando se decida avanzar)

1. `seed-content.js`: agregar `lang: 'es'` a los artículos actuales y cargar los nuevos con `lang: 'en'`.
2. `content-feed.js`: filtrar por idioma del usuario (ver punto de abajo).
3. `cleanup-old-content.js`: contemplar `lang` para no borrar los artículos del otro idioma.
4. `firestore.rules`: sin cambios (escritura sigue bloqueada, lectura sigue abierta a autenticados).

## Decisión previa que depende de vos

La app entera está en español. Mostrar Blog en inglés solo tiene sentido junto con una versión en inglés de la interfaz (ver la conversación de costo de i18n). Mientras la UI siga en español, no conviene cargar contenido en inglés.

**Paso mínimo útil ahora:** nada de código. Primero decidir si se avanza con la UI en inglés; si sí, este plan se ejecuta junto con eso.
