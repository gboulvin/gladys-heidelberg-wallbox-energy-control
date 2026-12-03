# Heidelberg Wallbox Energy

Supervisa y controla una wallbox **Heidelberg Energy Control** por Modbus, todo en su red local.

## Instalación

1. En Gladys, abra **Integraciones** y luego la tienda de integraciones externas.
2. Busque **Heidelberg Wallbox Energy** y haga clic en **Instalar**.
3. Espere a que arranque el contenedor: la integración aparece en la lista.

## Configuración

La wallbox está cableada en RS-485 (Modbus RTU). Conéctela a la red con una pasarela Modbus TCP (o un puente TCP-serie) y rellene la pestaña **Configuración**:

- **Dirección de la pasarela**: dirección IP o nombre de host de la pasarela.
- **Puerto Modbus TCP**: 502 por defecto.
- **Dirección Modbus de la wallbox**: dirección esclava de la wallbox (1 por defecto).
- **Intervalo de actualización**: de 60 a 3600 segundos.

El botón **Probar la conexión** lee la wallbox una vez y muestra su estado. Todo es local: no se usa ninguna cuenta en la nube.

## Uso

Entre los dispositivos descubiertos, añada el dispositivo **Heidelberg Energy Control**. Ofrece:

- carga permitida (interruptor, bloqueo remoto), corriente máxima (6 a 16 A);
- vehículo conectado, cargando, potencia, energía total;
- corriente y tensión de cada fase, temperatura de la wallbox.

## Escenas y paneles

- **Disparadores**: vehículo conectado, vehículo desconectado, carga iniciada, carga finalizada, error de la wallbox. Cada uno se filtra por dispositivo y expone las variables `state` y `power`.
- **Acciones**: permitir o pausar la carga, ajustar la corriente máxima (6 a 16 A), actualizar la wallbox (devuelve potencia, cargando y conectado).
- **Widget**: _Wallbox_ muestra potencia, energía total, estado, permiso de carga y corriente máxima, con los botones _Permitir la carga_ y _Pausar la carga_.

## Ayuda

¿Una pregunta o un problema? Pregunte en el [foro de la comunidad Gladys](https://community.gladysassistant.com) o abra una incidencia en el [repositorio de GitHub](https://github.com/gboulvin/gladys-heidelberg-wallbox-energy-control/issues).
