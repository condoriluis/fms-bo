# 05 — Accesibilidad

Objetivo: WCAG 2.2 nivel AA.

## ✅ A11Y-01 · Botones y enlaces anidados — P1 · S

**Problema (comprobado).** En la cuadrícula, toda la miniatura es un `<button>` que contiene el enlace "abrir" y el botón "copiar". Es HTML inválido, React lo reporta como error, y copiar **también abre la vista previa**.

**Cambio.** La tarjeta es un `<article>` con elementos hermanos: botón de vista previa que cubre la imagen y, aparte, la barra de acciones posicionada encima.

- [ ] Copiar no abre la vista previa.
- [ ] Consola sin errores de anidamiento.

## ✅ A11Y-02 · Nombres accesibles — P1 · S

**Problema.** 28 botones visibles sin nombre y 13 campos sin etiqueta en una lista de 10 archivos.

| Elemento | `aria-label` |
|---|---|
| Copiar | `Copiar enlace de {nombre}` |
| Eliminar | `Eliminar {nombre}` |
| Vista previa | `Ver {nombre}` |
| Lista / cuadrícula | `Vista de lista` / `Vista de cuadrícula`, con `aria-pressed` |
| Buscador | `Buscar archivos` |
| Selects | `<label class="sr-only">` |
| Tema | `Tema del sistema` / `claro` / `oscuro` |
| Cerrar diálogo | `Cerrar` (hoy "Close") |

- [ ] `axe` sin fallos en `button-name`, `label` ni `select-name`.

## ✅ A11Y-03 · Uso completo con teclado y táctil — P1 · M

- Copiar en cuadrícula solo aparece con el ratón encima: en táctil no se ve y con teclado recibe foco siendo invisible. Usar `group-focus-within:opacity-100` y mostrarlo siempre con `@media (hover: none)`.
- La zona de arrastre debe tener dentro un botón real "Selecciona archivos".
- El botón de ver contraseña en login tiene `tabIndex={-1}`: quitarlo.
- El selector de tema declara `role="radio"` sin flechas: usar el `RadioGroup` de Radix que ya existe.
- Objetivos táctiles de 24 × 24 px como mínimo (AA); recomendado 44 × 44 en móvil. La papelera de cuadrícula está justo en 24.

- [ ] Subir, renombrar, copiar, ver y eliminar sin ratón, con foco siempre visible.

## ✅ A11Y-04 · Estructura — P2 · S

- Un solo `<main>` (hoy 2: layout y página; también en `loading.tsx`).
- Un `<h1>`: "Archivos". Hoy no hay ninguno, y el pie usa `<h3>`.
- `<th scope="col">` y `<caption class="sr-only">` en la tabla.
- Enlace "Saltar al contenido".

- [ ] Encabezados sin saltos de nivel.

## ✅ A11Y-05 · Contraste — P1 · S

- Enlaces en tema oscuro: 3,42:1. Usar `dark:text-blue-400`.
- "TOTAL" a 10 px y 50 % de opacidad: subir a 12 px sin opacidad.
- Al arrastrar, el fondo azul intenso lleva texto gris: usar el estado de `UX-05`.
- Revisar los nombres de tecnologías del pie, en amarillo y celeste sobre blanco (se retiran en `UX-11`).

- [ ] Texto normal ≥ 4,5:1 y controles ≥ 3:1 en ambos temas.

## ✅ A11Y-06 · Cambios anunciados — P2 · S

- Región `aria-live="polite"` para "5 resultados" y el fin de cada subida.
- Progreso con `role="progressbar"` y `aria-valuenow`.
- Al borrar, el foco pasa al siguiente archivo; hoy se pierde porque la fila desaparece.

- [ ] Un lector de pantalla anuncia resultados, progreso y borrado.

## ✅ A11Y-07 · Formularios — P2 · S

- `aria-invalid` y `aria-describedby` en los errores de login y registro.
- `autoComplete`: `name`, `email` y `new-password` en registro.
- Botones "Ver" del registro con `aria-label` y `aria-pressed`, iguales a los del login.

- [ ] El error se lee al enfocar el campo.

## ✅ A11Y-08 · Movimiento reducido — P3 · S

Respetar `prefers-reduced-motion`: usar `motion-reduce:` en zoom, pulsos y desplazamientos.

- [ ] Con la preferencia activa no hay animaciones decorativas.
