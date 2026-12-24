# Subida de audio de ensayo a GitHub

El equipo musical puede guardar audios en **Material de ensayo** de cada canto,
sin gestionar claves ni entrar a GitHub. Los formatos admitidos son MP3, M4A, WAV
y OGG, hasta 25 MB. Utiliza únicamente archivos que tengas permiso para compartir.

## Autenticación automática

Los audios de hasta 3 MB se guardan mediante la función del servidor. Para audios
mayores de 3 MB, el servidor autoriza la subida directa desde el navegador mediante
un token de instalación de corta duración con permiso Contents: write, limitado
al repositorio de música. El token para la subida directa no se reutiliza en el
servidor. Después de subir, el backend guarda los metadatos en Firestore.

PDFs, portadas y guías utilizan la misma GitHub App **Roca Eterna Practice Upload**.
No dependen de un token personal de renovación anual. Para revisar las variables,
los permisos y la recuperación, consulta [Subida de PDFs](subida-pdf-github.md).

Comprobación sin subir un archivo: **Configuración → Repertorio → Conexión de archivos**.
