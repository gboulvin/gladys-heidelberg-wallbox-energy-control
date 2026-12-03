# Heidelberg Wallbox Energy

Überwachen und steuern Sie eine **Heidelberg Energy Control** Wallbox über Modbus, komplett in Ihrem lokalen Netzwerk.

## Installation

1. Öffnen Sie in Gladys **Integrationen** und dann den Store für externe Integrationen.
2. Suchen Sie **Heidelberg Wallbox Energy** und klicken Sie auf **Installieren**.
3. Warten Sie, bis der Container gestartet ist: die Integration erscheint in der Liste.

## Konfiguration

Die Wallbox ist per RS-485 (Modbus RTU) verkabelt. Binden Sie sie über ein Modbus-TCP-Gateway (oder eine TCP-Seriell-Bridge) ins Netzwerk ein und füllen Sie den Tab **Konfiguration** aus:

- **Gateway-Adresse**: IP-Adresse oder Hostname des Gateways.
- **Modbus-TCP-Port**: standardmäßig 502.
- **Modbus-Geräteadresse**: Slave-Adresse der Wallbox (standardmäßig 1).
- **Aktualisierungsintervall**: 60 bis 3600 Sekunden.

Die Schaltfläche **Verbindung testen** liest die Wallbox einmal und zeigt ihren Zustand. Alles bleibt lokal: es wird kein Cloud-Konto verwendet.

## Verwendung

Fügen Sie unter den gefundenen Geräten das Gerät **Heidelberg Energy Control** hinzu. Es bietet:

- Laden erlaubt (Schalter, Fernsperre), Maximalstrom (6 bis 16 A);
- Fahrzeug verbunden, Laden, Leistung, Gesamtenergie;
- Strom und Spannung jeder Phase, Temperatur der Wallbox.

## Szenen und Dashboards

- **Auslöser**: Fahrzeug verbunden, Fahrzeug getrennt, Laden gestartet, Laden beendet, Wallbox-Fehler. Jeder lässt sich nach Gerät filtern und liefert die Variablen `state` und `power`.
- **Aktionen**: Laden erlauben oder pausieren, Maximalstrom einstellen (6 bis 16 A), Wallbox aktualisieren (liefert Leistung, Laden und Verbunden).
- **Widget**: _Wallbox_ zeigt Leistung, Gesamtenergie, Zustand, Ladeerlaubnis und Maximalstrom, mit den Schaltflächen _Laden erlauben_ und _Laden pausieren_.

## Hilfe

Eine Frage oder ein Problem? Fragen Sie im [Gladys-Community-Forum](https://community.gladysassistant.com) oder öffnen Sie ein Issue im [GitHub-Repository](https://github.com/gboulvin/gladys-heidelberg-wallbox-energy-control/issues).
