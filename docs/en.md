# Heidelberg Wallbox Energy

Monitor and control a **Heidelberg Energy Control** wallbox over Modbus, entirely on your local network.

## Installation

1. In Gladys, open **Integrations**, then the external integrations store.
2. Search for **Heidelberg Wallbox Energy** and click **Install**.
3. Wait for the container to start: the integration shows up in the list.

## Configuration

The wallbox is wired in RS-485 (Modbus RTU). Connect it to the network through a Modbus TCP gateway (or a TCP-to-serial bridge), then fill in the **Configuration** tab:

- **Gateway address**: IP address or host name of the gateway.
- **Modbus TCP port**: 502 by default.
- **Modbus unit address**: slave address of the wallbox (1 by default).
- **Refresh interval**: from 60 to 3600 seconds.

The **Test the connection** button reads the wallbox once and shows its state. Everything stays local: no cloud account is involved.

## Usage

Open the integration's discovered devices and add the **Heidelberg Energy Control** device. It exposes:

- charging allowed (switch, remote lock), maximum current (6 to 16 A);
- vehicle connected, charging, power, total energy;
- current and voltage of each phase, wallbox temperature.

## Scenes and dashboards

- **Triggers**: vehicle connected, vehicle disconnected, charging started, charging stopped, wallbox error. Each can be filtered by device and exposes the variables `state` and `power`.
- **Actions**: allow or pause charging, set the maximum current (6 to 16 A), refresh the wallbox (returns power, charging and plugged).
- **Widget**: _Wallbox_ shows power, total energy, state, charging permission and maximum current, with _Allow charging_ and _Pause charging_ buttons.

## Help

A question or a problem? Ask on the [Gladys community forum](https://community.gladysassistant.com) or open an issue on the [GitHub repository](https://github.com/gboulvin/gladys-heidelberg-wallbox-energy-control/issues).
