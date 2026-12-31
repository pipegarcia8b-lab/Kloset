# Sistema de diseño de la prueba

Mezcla del diseño original de Kloset y del que se hizo con la skill UI UX Pro Max.

| Parte | Viene de | Cómo es |
|---|---|---|
| Acento | Original | Azul `#2438C9` en botones principales, enlaces, lo activo y agregar |
| Formas | Original | Botones y tarjetas de esquina redondeada, fichas en píldora, colores en círculo, botón redondo de agregar |
| Rejilla del clóset | Original | Catálogo continuo: fotos de lado a lado, separadas por líneas finas |
| Títulos y letra | Skill | Títulos grandes en Outfit, el resto en Rubik. Van en `fuentes/` para funcionar sin internet |
| Neutros | Skill | `#FAFAFA`, `#18181B`, `#E4E4E7`, `#475569` |
| Íconos | Skill | Phosphor, estilo regular, en `app/iconos.js`; relleno solo para «Guardado» |
| Organización | Skill | Tipos con su cantidad, filtros en una hoja, ocasiones en cuadrícula, «¿Estás en la tienda?» destacado |
| Movimiento | Skill | Sutil, 200 a 260 ms. Se apaga con «reducir movimiento» |

## Reglas aplicadas

- Botones y campos de al menos 44 px, y respuesta visible al tocar.
- Los errores salen junto a cada campo y el foco va al primero.
- Los filtros activos quedan a la vista y se quitan de un toque.
- El color nunca va solo: siempre lleva su nombre.
- Desde 1024 px la barra de abajo pasa a la izquierda.
- Sin modo oscuro: las fotos tienen fondo blanco y quedarían como cuadros brillantes.

## Licencias

Outfit y Rubik: SIL OFL 1.1 (`fuentes/`). Phosphor Icons: MIT.
