# Subir o reemplazar PDFs y portadas desde la app

## Para el equipo de música

Entra con Google a https://musica.rocaeternamexico.com.mx, abre un canto y elige
**Editar canto**. En **PDF local para unir servicios**, selecciona **Subir/Reemplazar
PDF local** o **Importar desde enlace**. Guarda y espera unos minutos a que el
archivo aparezca en producción. No hay que entrar a GitHub ni generar tokens.

Un administrador puede abrir **Configuración → Repertorio → Conexión de archivos →
Comprobar conexión**. Si aparece «Conexión correcta», el servidor pudo obtener
permisos de escritura de GitHub para el repositorio. Esta prueba no modifica nada.

## Solo si un técnico debe recuperar la conexión

El proyecto de Vercel `roca-eterna-musica-push` autentica las operaciones de archivos
con la GitHub App **Roca Eterna Practice Upload**, instalada únicamente en
`rocaeterna-mexico/roca-eterna-musica`. La App necesita Contents: Read and write.
El servidor firma un JWT y solicita un token de instalación de una hora restringido
al repositorio y a contenidos; el token se obtiene automáticamente en cada petición.
La credencial permanente de usuario `GITHUB_PDF_UPLOAD_TOKEN` ya no se utiliza.
GitHub registra las operaciones como la App; la auditoría de Firebase registra
qué integrante hizo la modificación.

Variables de servidor (ya configuradas en Vercel; no publicar sus valores):

- GITHUB_PRACTICE_UPLOAD_APP_ID
- GITHUB_PRACTICE_UPLOAD_INSTALLATION_ID
- GITHUB_PRACTICE_UPLOAD_PRIVATE_KEY (clave privada de la App)
- GITHUB_PDF_UPLOAD_OWNER=rocaeterna-mexico
- GITHUB_PDF_UPLOAD_REPO=roca-eterna-musica
- GITHUB_PDF_UPLOAD_BRANCH=main
- GITHUB_PDF_UPLOAD_BASE_PATH=public/pdfs
- GITHUB_COVERS_BASE_PATH=public/covers (opcional)
- GITHUB_PRACTICE_GUIDES_BASE_PATH=public/practice-guides (opcional)
- FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY

Si se revoca la clave privada de la App o se reinstala en GitHub, genera una
nueva clave privada de la App o actualiza el ID de instalación según corresponda,
guarda los nuevos valores en Vercel y publica de nuevo el backend. Nunca envíes
claves por WhatsApp, correo o un chat, ni las agregues al repositorio.

## Límites y seguridad

- Solo integrantes activos con rol admin o editor pueden cambiar archivos.
- Se validan el ID token de Firebase, el origen permitido y App Check cuando se exige.
- Se aceptan PDFs reales; hasta 3 MB desde el navegador, 4 MB en el servidor,
  20 MB por enlace HTTPS público. Los archivos existentes y sus rutas se conservan.
- Los permisos para portadas y guías se obtienen con la misma App.
- El commit a main activa el flujo de GitHub Pages. La app guarda la versión
  del PDF para que el navegador reciba el archivo actualizado.
