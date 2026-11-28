# Citas Fácil

Prototipo web para organizar solicitudes de ingreso de mercancía. El proyecto conserva el backend Java 17 / Spring Boot y agrega un frontend React + Vite conectado a sus servicios de citas.

## Funciones del prototipo

- Presenta las operaciones de entrega, recojo, importación y devolución.
- Consulta los horarios disponibles por tipo de operación y fecha.
- Registra una solicitud con proveedor, responsable y datos de transporte.
- Muestra el identificador devuelto por el backend al crear la cita.
- Incluye una sección para incorporar el video de demostración de la actividad.

## Ejecutar el frontend

Requiere Node.js y npm. En `Frontend/Frontend`:

```bash
npm install
npm run dev
```

Vite envía `/api` y `/usuarios` al backend local `http://localhost:8080`. Si el backend está en otra dirección, crea un archivo `.env` en esa carpeta:

```env
VITE_API_BASE_URL=https://direccion-de-tu-api
VITE_DEMO_VIDEO_URL=https://www.youtube.com/embed/ID_DEL_VIDEO
```

`VITE_API_BASE_URL` es el origen del backend, sin `/api` al final. La API del proyecto conserva su `context-path` `/api` y las rutas REST de citas `/api/citas`, por lo que las solicitudes de citas quedan en `/api/api/citas`.

## Backend

El backend está en `Backend/ProyectoTayrona`. Requiere Java 17, PostgreSQL y una llave JWT en Base64 de al menos 32 bytes. Configura `JWT_SECRET_KEY` en el entorno antes de iniciarlo. Para Compose, configura también los secretos indicados por `env.example` y `compose.yaml`.

Rutas principales:

| Uso | Método y ruta |
| --- | --- |
| Crear solicitud | `POST /api/api/citas` |
| Consultar disponibilidad | `GET /api/api/horarios/disponibles/{tipo}/{fecha}` |
| Tipos de cita | `GET /api/api/horarios/tipos-cita` |

El origen del frontend debe incluirse en `CORS_ALLOWED_ORIGINS` cuando no se ejecute desde `localhost:5173` o `localhost:4173`.

### Primer administrador en Render

El backend crea el primer administrador únicamente si no hay usuarios y se configuran estas variables privadas en el servicio `citas-facil-api`:

```env
INITIAL_ADMIN_NAME=Nombre del administrador
INITIAL_ADMIN_EMAIL=correo@empresa.com
INITIAL_ADMIN_PASSWORD=Contraseña segura con al menos 8 caracteres, una mayúscula y un número
```

Al iniciar, la aplicación guarda la contraseña con BCrypt. Después de confirmar que el usuario puede iniciar sesión, elimina las tres variables de Render y vuelve a desplegar. La inicialización no reemplaza ni modifica usuarios existentes. Los endpoints de gestión de usuarios requieren un JWT de administrador.
