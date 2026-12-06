// Pin data for the pinout viewer. Chip-level facts; boards can route pins differently.
window.PINOUT = (() => {
  const P = (status, tags = [], notes = [], alt = '') => ({ status, tags, notes, alt });
  const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
  const mod = (o, n, status, tags = [], notes = []) => {
    const b = o[n] || P('ok');
    o[n] = { ...b, status, tags: [...b.tags, ...tags], notes: [...b.notes, ...notes] };
  };
  const FLASH = 'Used by the SPI flash. Do not use.';
  const BOOT = 'Strapping pin: held low at reset it starts the flash bootloader. Usually the BOOT button.';
  const STRAP = 'Strapping pin: its level at reset affects boot. Do not drive it during reset.';
  const USB = 'Used by native USB (serial and JTAG). Avoid if you use the USB port.';

  // ---- ESP32 ----
  const esp32 = {
    0: P('warn', ['ADC2_CH1', 'Touch1'], [BOOT, 'Outputs a PWM signal at boot.']),
    1: P('warn', ['UART0 TX'], ['Console and upload serial output. Avoid unless you free Serial.']),
    2: P('warn', ['ADC2_CH2', 'Touch2'], ['Strapping pin: must be low or floating to flash.', 'Often wired to the on-board LED.']),
    3: P('warn', ['UART0 RX'], ['Console and upload serial input. Avoid unless you free Serial.']),
    4: P('ok', ['ADC2_CH0', 'Touch0']),
    5: P('warn', ['SPI CS (VSPI)'], ['Strapping pin.', 'Outputs a PWM signal at boot.']),
    12: P('warn', ['ADC2_CH5', 'Touch5', 'SPI MISO (HSPI)'], ['Strapping pin: must be low at boot on 3.3 V flash modules, or the chip may not start.']),
    13: P('ok', ['ADC2_CH4', 'Touch4', 'SPI MOSI (HSPI)']),
    14: P('ok', ['ADC2_CH6', 'Touch6', 'SPI CLK (HSPI)'], ['Outputs a PWM signal at boot.']),
    15: P('warn', ['ADC2_CH3', 'Touch3', 'SPI CS (HSPI)'], ['Strapping pin: low at boot silences the boot log.', 'Outputs a PWM signal at boot.']),
    16: P('ok', ['UART2 RX'], ['Used by PSRAM on WROVER modules.']),
    17: P('ok', ['UART2 TX'], ['Used by PSRAM on WROVER modules.']),
    18: P('ok', ['SPI CLK (VSPI)']),
    19: P('ok', ['SPI MISO (VSPI)']),
    21: P('ok', ['I2C SDA (default)']),
    22: P('ok', ['I2C SCL (default)']),
    23: P('ok', ['SPI MOSI (VSPI)']),
    25: P('ok', ['DAC1', 'ADC2_CH8']),
    26: P('ok', ['DAC2', 'ADC2_CH9']),
    27: P('ok', ['ADC2_CH7', 'Touch7']),
    32: P('ok', ['ADC1_CH4', 'Touch9']),
    33: P('ok', ['ADC1_CH5', 'Touch8']),
    34: P('in', ['ADC1_CH6'], ['Input only. No internal pull-up or pull-down.']),
    35: P('in', ['ADC1_CH7'], ['Input only. No internal pull-up or pull-down.']),
    36: P('in', ['ADC1_CH0'], ['Input only. No internal pull-up or pull-down.'], 'VP'),
    39: P('in', ['ADC1_CH3'], ['Input only. No internal pull-up or pull-down.'], 'VN'),
  };
  range(6, 11).forEach((n) => { esp32[n] = P('bad', ['Flash'], [FLASH]); });

  // ---- ESP32-S3 ----
  const s3 = {};
  [...range(0, 21), ...range(26, 48)].forEach((n) => {
    const t = [];
    if (n >= 1 && n <= 10) t.push(`ADC1_CH${n - 1}`);
    if (n >= 11 && n <= 20) t.push(`ADC2_CH${n - 11}`);
    if (n >= 1 && n <= 14) t.push(`Touch${n}`);
    s3[n] = P('ok', t);
  });
  mod(s3, 0, 'warn', [], [BOOT]);
  mod(s3, 3, 'warn', [], ['Strapping pin: selects the JTAG signal source. Leave it unused if unsure.']);
  mod(s3, 19, 'warn', ['USB D-'], [USB]); mod(s3, 20, 'warn', ['USB D+'], [USB]);
  range(26, 32).forEach((n) => mod(s3, n, 'bad', ['Flash/PSRAM'], ['Used by the SPI flash and PSRAM. Do not use.']));
  range(33, 37).forEach((n) => mod(s3, n, 'warn', [], ['Used by octal PSRAM or flash on modules such as N8R8 and N16R8. Only free on modules without octal PSRAM.']));
  mod(s3, 39, 'ok', ['JTAG MTCK']); mod(s3, 40, 'ok', ['JTAG MTDO']); mod(s3, 41, 'ok', ['JTAG MTDI']); mod(s3, 42, 'ok', ['JTAG MTMS']);
  mod(s3, 43, 'warn', ['UART0 TX'], ['Console and upload serial output.']);
  mod(s3, 44, 'warn', ['UART0 RX'], ['Console and upload serial input.']);
  mod(s3, 45, 'warn', [], ['Strapping pin: selects the flash voltage.']);
  mod(s3, 46, 'warn', [], ['Strapping pin: controls boot message printing.']);
  mod(s3, 8, 'ok', ['I2C SDA (Arduino default)']); mod(s3, 9, 'ok', ['I2C SCL (Arduino default)']);
  mod(s3, 10, 'ok', ['SPI CS (Arduino default)']); mod(s3, 11, 'ok', ['SPI MOSI (Arduino default)']);
  mod(s3, 12, 'ok', ['SPI CLK (Arduino default)']); mod(s3, 13, 'ok', ['SPI MISO (Arduino default)']);

  // ---- ESP32-S2 ----
  const s2 = {};
  [...range(0, 21), ...range(26, 46)].forEach((n) => {
    const t = [];
    if (n >= 1 && n <= 10) t.push(`ADC1_CH${n - 1}`);
    if (n >= 11 && n <= 20) t.push(`ADC2_CH${n - 11}`);
    if (n >= 1 && n <= 14) t.push(`Touch${n}`);
    s2[n] = P('ok', t);
  });
  mod(s2, 17, 'ok', ['DAC1']); mod(s2, 18, 'ok', ['DAC2']);
  mod(s2, 0, 'warn', [], [BOOT]);
  mod(s2, 19, 'warn', ['USB D-'], [USB]); mod(s2, 20, 'warn', ['USB D+'], [USB]);
  range(26, 32).forEach((n) => mod(s2, n, 'bad', ['Flash/PSRAM'], ['Used by the SPI flash and PSRAM. Do not use.']));
  mod(s2, 43, 'warn', ['UART0 TX'], ['Console and upload serial output.']);
  mod(s2, 44, 'warn', ['UART0 RX'], ['Console and upload serial input.']);
  mod(s2, 45, 'warn', [], ['Strapping pin: selects the flash voltage.']);
  mod(s2, 46, 'in', [], ['Input only.', 'Strapping pin: controls boot message printing.']);

  // ---- ESP32-C3 ----
  const c3 = {};
  range(0, 21).forEach((n) => {
    const t = [];
    if (n <= 4) t.push(`ADC1_CH${n}`);
    if (n === 5) t.push('ADC2_CH0');
    c3[n] = P('ok', t);
  });
  mod(c3, 2, 'warn', [], [STRAP]); mod(c3, 8, 'warn', [], [STRAP]); mod(c3, 9, 'warn', [], [BOOT]);
  mod(c3, 11, 'warn', [], ['Can be tied to flash power on some modules. Leave unused if unsure.']);
  range(12, 17).forEach((n) => mod(c3, n, 'bad', ['Flash'], [FLASH]));
  mod(c3, 18, 'warn', ['USB D-'], [USB]); mod(c3, 19, 'warn', ['USB D+'], [USB]);
  mod(c3, 20, 'warn', ['UART0 RX'], ['Console and upload serial input.']);
  mod(c3, 21, 'warn', ['UART0 TX'], ['Console and upload serial output.']);
  mod(c3, 8, 'warn', ['I2C SDA (Arduino default)']); mod(c3, 9, 'warn', ['I2C SCL (Arduino default)']);
  mod(c3, 7, 'ok', ['SPI CS (Arduino default)']); mod(c3, 6, 'ok', ['SPI MOSI (Arduino default)']);
  mod(c3, 5, 'ok', ['SPI MISO (Arduino default)']); mod(c3, 4, 'ok', ['SPI CLK (Arduino default)']);

  // ---- ESP32-C6 ----
  const c6 = {};
  range(0, 30).forEach((n) => { c6[n] = P('ok', n <= 6 ? [`ADC1_CH${n}`] : []); });
  [4, 5, 8, 15].forEach((n) => mod(c6, n, 'warn', [], [STRAP]));
  mod(c6, 9, 'warn', [], [BOOT]);
  mod(c6, 12, 'warn', ['USB D-'], [USB]); mod(c6, 13, 'warn', ['USB D+'], [USB]);
  mod(c6, 16, 'warn', ['UART0 TX'], ['Console and upload serial output.']);
  mod(c6, 17, 'warn', ['UART0 RX'], ['Console and upload serial input.']);
  range(24, 30).forEach((n) => mod(c6, n, 'bad', ['Flash'], [FLASH]));
  mod(c6, 6, 'ok', ['I2C SDA (Arduino default)']); mod(c6, 7, 'ok', ['I2C SCL (Arduino default)']);
  mod(c6, 18, 'ok', ['SPI CS (Arduino default)']); mod(c6, 19, 'ok', ['SPI MOSI (Arduino default)']);
  mod(c6, 20, 'ok', ['SPI MISO (Arduino default)']); mod(c6, 21, 'ok', ['SPI CLK (Arduino default)']);

  const chips = { esp32, esp32s2: s2, esp32s3: s3, esp32c3: c3, esp32c6: c6 };
  Object.values(chips).forEach((c) => Object.values(c).forEach((p) => {
    if (p.tags.some((t) => t.startsWith('ADC2'))) p.notes.push('ADC2: analogRead does not work while Wi-Fi is on.');
  }));

  // Physical layout of the common 30-pin DOIT ESP32 DevKit V1 (antenna at the top, USB at the bottom).
  const g = (n, label) => ({ g: n, label: label || 'GPIO' + n });
  const gnd = { t: 'gnd', label: 'GND', desc: 'Ground.' };
  const layouts = {
    esp32: [{
      id: 'devkit30', name: 'DevKit V1 (30-pin)',
      left: [
        { t: 'en', label: 'EN', desc: 'Enable. Pull low to reset the chip.' }, g(36, 'VP'), g(39, 'VN'), g(34), g(35), g(32), g(33), g(25), g(26), g(27), g(14), g(12), g(13), gnd,
        { t: 'pwr', label: 'VIN', desc: '5 V from USB or an external supply.' },
      ],
      right: [
        g(23), g(22), g(1, 'TX0'), g(3, 'RX0'), g(21), g(19), g(18), g(5), g(17, 'TX2'), g(16, 'RX2'), g(4), g(2), g(15), gnd,
        { t: 'pwr', label: '3V3', desc: '3.3 V supply. Never connect 5 V to a GPIO.' },
      ],
    }],
  };

  const names = { esp32: 'ESP32', esp32s2: 'ESP32-S2', esp32s3: 'ESP32-S3', esp32c3: 'ESP32-C3', esp32c6: 'ESP32-C6' };
  return { chips, layouts, names };
})();
