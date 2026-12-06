# Putting ESP32 Studio on GitHub

## 1. Create the repository
1. Sign in at github.com and click **New repository**.
2. Name: `ESP32-Studio`. Make it **Public** (free installer builds need a public repo). Do not tick "Add a README".
3. Click **Create repository**.

## 2. Upload the project
**Easiest:** install GitHub Desktop, choose **Add local repository**, pick the project folder, then **Publish repository**.

**Or with git** (in the project folder):
```
git init
git add .
git commit -m "ESP32 Studio 0.2.0"
git branch -M main
git remote add origin https://github.com/ginges3Dprints/ESP32-Studio.git
git push -u origin main
```

## 3. Fill in the listing
On the repository page click the gear next to **About** and enter:

- **Description:** A friendly desktop IDE for ESP32 boards: Arduino-style simplicity with a pinout viewer, library fixer, crash decoder and wireless upload. Windows.
- **Topics:** esp32, arduino, ide, electron, arduino-cli, esp32-c3, esp32-s3, embedded, iot, desktop-app
- Tick **Releases**.

Optional: add a screenshot to the repository (for example `docs/screenshot.png`) and add `![ESP32 Studio](docs/screenshot.png)` under the title in README.md.

## 4. Publish the first release
Run in the project folder:
```
git tag v0.2.0
git push origin v0.2.0
```
GitHub builds the installer (a few minutes, see the **Actions** tab) and attaches `ESP32-Studio-Setup-0.2.0.exe` to a new release. Edit the release to add notes, for example:

> First public release. Build and upload for all ESP32 variants, automatic libraries and conflict fixing, pinout viewer, crash decoder, wireless upload, partition editor, upload history and more.

## 5. Later releases
Change `version` in `package.json` (for example to 0.2.1), commit, then tag and push `v0.2.1`. Installed copies of the app notice the new release and show a notice.
