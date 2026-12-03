# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

## [1.1.0] - 2026-12-03

### Added

- First version of the Heidelberg Wallbox Energy integration, created from the Gladys JavaScript template.
- Heidelberg Energy Control wallbox read and driven locally over Modbus TCP (no dependency): state, power, energy, per-phase current and voltage, temperature, charging permission and maximum current (6 to 16 A).
- Scene triggers: vehicle connected, vehicle disconnected, charging started, charging stopped, wallbox error.
- Scene actions: allow or pause charging, set the maximum current, refresh the wallbox.
- Dashboard widget with live power and energy, state, and allow / pause buttons.
- Catalog and manifest texts in English, French, German and Spanish; the SDK was already at its latest version (0.16.1).

### Removed

- The template demo devices (weather station, plug, light, switch, camera, motion sensor) with their manifest entries, tests and documentation.

[Unreleased]: https://github.com/gboulvin/gladys-heidelberg-wallbox-energy-control/compare/v1.1.0...HEAD
[1.1.0]: https://github.com/gboulvin/gladys-heidelberg-wallbox-energy-control/releases/tag/v1.1.0
