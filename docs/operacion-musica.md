# Música Roca Eterna · Guía de administración

## Cada semana

1. En Repertorio, agrega candidatos con el icono de lista. En Consultar por pasaje escribe la referencia y elige la fecha prevista. Se pueden combinar consultas. Mi lista permanece en el navegador del dispositivo para el mismo usuario. En equipos compartidos vacíala al terminar.
2. Usa Copiar o Compartir para consultar con el pastor. Quita los descartados y elige Crear programación con esta lista. Antes de guardar confirma el pasaje, la fecha, la hora, el líder y el orden. Si mezclas pasajes revisa qué referencia corresponde al sermón.
3. Comprueba las advertencias de rotación. Los colores orientan y permiten repetir si la letra lo justifica. Los servicios de Jóvenes quedan fuera de las métricas. Dos servicios del mismo día suman dos usos y se separan de la mediana de días.
4. Para anunciar un canto nuevo o especial, marca la opción en el editor y completa la segunda ficha después de guardar. También puedes crear el aviso desde la fecha en el calendario. El aviso se guarda por separado del orden de cantos.
5. En Servicios abre el servicio y comprueba Ensayar y el PDF unido. En Servicios → Historial se puede descargar el CSV. En Estadísticas pulsa un conteo mensual para ver las fechas.

## Acceso y respaldos

En Ajustes → Integrantes revisa el correo y el rol. Consulta sirve para ensayar, Editor para programar y Administrador para gestionar integrantes y copias. Verifica que dos responsables puedan entrar con cuentas individuales. Los permisos de la app son independientes de los del alojamiento.

Antes de importar o hacer cambios grandes abre Ajustes → Sistema → Respaldo de datos. Usa una conexión estable. El archivo JSON contiene datos personales. Guárdalo en almacenamiento privado con acceso restringido. Verifica la fecha y las cantidades. La lectura de Firestore consume cuota. Conserva también los archivos originales del repertorio.

Para un error puntual consulta Auditoría. Para una recuperación mayor, trabaja primero en un proyecto de prueba. El formato roca-musica-v1 incluye rutas de colecciones y filas con id y data. Revisa referencias, marcas de tiempo, guías y permisos con un responsable técnico antes de restaurar. No hay importación automática del respaldo. Es una exportación de datos de la app y no una instantánea transaccional de Firebase. Mantén por separado las copias de infraestructura, autenticación, reglas, archivos y configuración de despliegue. No subas respaldos ni claves al repositorio.

## Actualizar el repertorio y la aplicación

* Para agregar un canto busca primero el título, comprueba la versión, agrega nombre y tema, después letra, tono, PDF y enlaces. Comprueba el archivo como músico.
* El análisis teológico detallado es editorial. Valida con el pastor el resumen, las doctrinas y las referencias. El responsable técnico añade un perfil en src/data/theology.js con el archivo correspondiente en public/pdfs y actualiza el conteo esperado en src/services/theology.test.js. Conserva el orden de los perfiles.
* Para reconstruir las afinidades, usa una carpeta de trabajo privada con tokenizer.json y model.onnx del modelo indicado en scripts/encode_theology.py. Instala numpy, tokenizers, onnxruntime, pymupdf y rapidocr_onnxruntime. Ejecuta con Python scripts/encode_theology.py, scripts/encode_songs.py y scripts/build_affinity.py en ese orden, pasando a cada uno la misma carpeta como primer argumento. Revisa resultados antes de publicar. Los vectores de versículos se pueden reutilizar si no cambiaron el modelo ni el texto bíblico.
* Para publicar, en una copia limpia del proyecto usa npm ci, node --test src/services/*.test.js y npm run build. Actualiza las versiones en public/version.json y src/data/changelog.js. Revisa en modo local los perfiles de consulta y administración. El flujo de GitHub Pages publica desde main. Comprueba version.json, el acceso, la lectura de un servicio y el PDF. Comprueba el despliegue de Vercel por separado si se editaron funciones de api.
* Si una publicación falla, recupera la última revisión estable en una nueva confirmación con número de compilación superior. Conserva los datos y los accesos durante la revisión.
