# Provenance and compatibility release

This plugin is based on the source at mdev commit `d691cd8881d6d230d045286e8381f6d63abb947d` (version `0.2.4`). NanoAI's prior platform-repository fork added DSH `0.2.2-rc.1` to the declared peer range, raised the release version to `0.2.5-nanoai.1`, and added isolated interaction/entry-point regression tests. Those changes are now maintained in this plugin repository; subsequent versions also update the client implementation.

The fork initially originated from the public NanoAI install archive for `dsh-desktop-sidebar-rail@0.2.4`, SHA-256 `7a2a887afb82c6a60569667b77b5927d41557c699f7138d8b111658631e89195`; the original MIT license is retained. The archive did not contain its referenced upstream test file. The added tests use mocked host APIs; live operation on DSH `0.2.2-rc.1` remains unverified.
