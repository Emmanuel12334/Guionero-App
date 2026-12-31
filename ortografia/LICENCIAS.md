# Diccionarios del corrector

Los archivos de esta carpeta se generan con `scripts/ortografia/crear.py` a partir de:

- **`es.bin` y `vos.bin`**: diccionarios ortográficos en español del proyecto RLA-ES (Santiago Bosio y colaboradores, <https://github.com/sbosio/rla-es>), en las variantes de varios países, con las palabras añadidas de `scripts/ortografia/extras.txt`. Se distribuyen bajo GNU GPL 3 o posterior, GNU LGPL 3 o posterior, o MPL 1.1 o posterior; aquí se usan bajo la **MPL**. Cambios: se despliegan todas las formas de cada palabra y se guardan en un grafo compacto.
- **`en.bin`**: diccionarios Hunspell `en_US` y `en_GB` derivados de SCOWL (Kevin Atkinson y colaboradores, <http://wordlist.sourceforge.net>), con su licencia de uso libre tipo MIT/BSD. Copyright 2000-2020 Kevin Atkinson. El texto completo está en el paquete npm `dictionary-en` (archivo `license`).
- **`frecuentes.txt`**: orden de uso de las palabras según FrequencyWords, de Hermit Dave (<https://github.com/hermitdave/FrequencyWords>), hecho con OpenSubtitles 2018. **CC BY-SA 4.0**; este archivo se comparte con la misma licencia. Cambios: se recortó y se dejaron solo palabras de los diccionarios de arriba.
- **`otros.txt`** (`scripts/ortografia/otros.cjs`): las palabras más usadas en francés, portugués, italiano y alemán, también de FrequencyWords (**CC BY-SA 4.0**, igual que este archivo), sin las que ya están en los diccionarios, y una lista propia de términos de vídeo, 3D e internet.
