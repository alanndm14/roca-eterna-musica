# Roca Eterna Música | Guía para responsables

Esta guía es para alguien que no programa. Para el trabajo de cada semana no
necesitas abrir GitHub, Vercel ni Firebase.

## 1. Entrar y usar

- Abre https://musica.rocaeternamexico.com.mx y entra con Google usando el
  correo autorizado de la iglesia. Cada músico debe usar su propio correo.
- **Repertorio:** busca un canto. Abre su ficha para ver letra, acordes, PDF
  y material de ensayo. Antes de agregar uno, comprueba que no exista.
- **Editar canto:** cambia los datos que necesites. Si hay un PDF actualizado,
  usa «Subir/Reemplazar PDF local» en el apartado de PDF; para una portada o
  guía, utiliza sus respectivos controles. Guarda y espera algunos minutos
  si el archivo todavía no aparece. No reemplaces archivos que estén correctos.
- **Servicios:** crea la programación, elige fecha, servicio y líder; ordena
  los cantos y guarda cuando estés listo para publicar. Usa «Ensayar» para
  preparar la música.

## 2. Diagnóstico que no modifica nada

En **Ajustes → Repertorio → Conexión de archivos**, pulsa
**Comprobar conexión**.

- Si dice «Conexión correcta», el servidor puede obtener los permisos de
  subida. Esta prueba no guarda ni elimina un archivo.
- Si falla, comprueba internet, espera un minuto y reintenta. Si sigue
  fallando, anota la hora y toma una captura de la pantalla para el responsable.
  No cambies claves, permisos o archivos al azar.
- Si no ves el botón, confirma que eres administrador y actualiza la app
  desde **Ajustes → Sistema → Actualizar app**.

## 3. Cada mes (unos minutos)

1. Abre la app, consulta un canto existente y un servicio.
2. Comprueba la conexión de archivos con el botón anterior.
3. En **Ajustes → Sistema → Respaldo de datos**, descarga el respaldo JSON.
   Guárdalo en una carpeta privada de la iglesia. Contiene datos internos y
   no incluye PDFs, audios, credenciales, ni Firebase Auth: conserva por
   separado los archivos de cantos y el código; recuperar datos requiere
   apoyo técnico.
4. Revisa si los correos de los servicios de alojamiento y dominio contienen
   alertas o vencimientos. No contrates un plan de pago sin autorización de
   la iglesia.

## 4. Si cambia el responsable

- En **Ajustes → Integrantes**, autoriza el correo del nuevo responsable con
  el rol mínimo que necesite. Solo un administrador debe administrar accesos.
- Confirma que el nuevo administrador pueda entrar y hacer un respaldo.
  Nunca retires al único administrador antes de confirmar el reemplazo.
- Conserva el acceso a la cuenta Google institucional, recuperación y
  autenticación de dos factores en manos de al menos dos responsables de
  confianza. No compartas contraseñas ni códigos de acceso por mensajes.
- Si alguien se retira, revisa sus accesos tanto en la app como en las cuentas
  de administración. No borres cuentas compartidas ni repositorios.

## 5. Si la página deja de funcionar

1. Abre la dirección en otro navegador o dispositivo. Revisa internet.
2. Si el sitio abre pero una subida falla, usa «Comprobar conexión».
3. Si la página o la conexión siguen fallando, pide apoyo técnico. Facilita
   la captura, la hora y qué estabas haciendo. No hace falta enviar secretos.
4. El responsable técnico puede revisar el
   [repositorio](https://github.com/rocaeterna-mexico/roca-eterna-musica),
   [Vercel](https://vercel.com/roca-eterna-mexico) y
   [Firebase](https://console.firebase.google.com/project/web-iglesia-musica/overview).
   Las copias de partituras editables están en Google Drive de la iglesia.
   Las alertas de dominio y correo se atienden en HostGator.

## 6. ¿Hay que programar o renovar tokens cada año?

No para las subidas habituales. La aplicación emplea una GitHub App que obtiene
permisos de corta duración automáticamente. Si se revoca la clave de esa App,
se pierde el acceso al repositorio o un servicio cambia sus límites, un técnico
deberá recuperar la conexión. El dominio y los servicios de alojamiento sí
tienen que mantenerse activos; revisa los avisos de vencimiento y la recuperación
de cuentas. Ningún servicio externo está garantizado indefinidamente.

Para soporte técnico: [subida de PDF/portada](subida-pdf-github.md) y
[subida de audio](subida-audio-github.md). No publiques contraseñas, tokens ni
claves privadas en el repositorio.
