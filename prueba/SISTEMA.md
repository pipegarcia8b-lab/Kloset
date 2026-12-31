# Sistema de diseño de la prueba

Hecho con la skill UI UX Pro Max. Su base tiene una ficha para «Wardrobe & Outfit Planner», y de ahí sale casi todo.

| Decisión | De la skill | Cómo se usa aquí |
|---|---|---|
| Estilo | Minimalism & Swiss Style | Rejilla, líneas de 1 px, esquinas rectas, sin sombras ni degradados |
| Títulos | Exaggerated Minimalism (moda, editorial) | Título de portada de 44 a 72 px |
| Letra | Outfit y Rubik | Outfit en títulos, Rubik en el resto. Van en `fuentes/` para funcionar sin internet |
| Acento | `#BE185D`, de la paleta de armario | Solo para lo activo, los enlaces y agregar |
| Neutros | `#FAFAFA`, `#18181B`, `#E4E4E7`, `#475569`, de la paleta editorial | Reemplazan el fondo rosado de la paleta de armario, que competía con los colores de la ropa |
| Íconos | Phosphor, estilo regular | `app/iconos.js`; relleno solo para «Guardado» |
| Movimiento | Sutil, 200 a 260 ms | Hojas y cambio de pantalla. Se apaga con «reducir movimiento» |

## Reglas aplicadas

- Botones y campos de al menos 44 px, y respuesta visible al tocar.
- Los errores salen junto a cada campo y el foco va al primero.
- Los filtros se abren en una hoja que dice cuántas prendas quedan; los activos quedan a la vista y se quitan de un toque.
- El color nunca va solo: siempre lleva su nombre.
- Desde 1024 px la barra de abajo pasa a la izquierda.

## Lo que no se siguió

- El patrón de «storytelling» con animaciones al bajar: es para páginas de venta, no para una app de uso diario.
- Modo oscuro: las fotos tienen fondo blanco y quedarían como cuadros brillantes.

## Licencias

Outfit y Rubik: SIL OFL 1.1 (`fuentes/`). Phosphor Icons: MIT.
