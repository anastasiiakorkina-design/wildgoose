/* ==========================================================================
   QR Code Generator — Lightweight, dependency-free
   Generates QR codes as SVG strings for embedding in HTML
   Supports alphanumeric content up to version 10 (medium URLs)
   ========================================================================== */

(function (root) {
  'use strict';

  // --- GF(256) arithmetic for Reed-Solomon ---
  var GF_EXP = new Array(512);
  var GF_LOG = new Array(256);

  (function initGalois() {
    var x = 1;
    for (var i = 0; i < 255; i++) {
      GF_EXP[i] = x;
      GF_LOG[x] = i;
      x = x << 1;
      if (x & 256) x ^= 0x11d;
    }
    for (var j = 255; j < 512; j++) {
      GF_EXP[j] = GF_EXP[j - 255];
    }
  })();

  function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return GF_EXP[GF_LOG[a] + GF_LOG[b]];
  }

  // --- Reed-Solomon generator polynomial ---
  function rsGenPoly(nsym) {
    var g = [1];
    for (var i = 0; i < nsym; i++) {
      var ng = new Array(g.length + 1);
      for (var k = 0; k < ng.length; k++) ng[k] = 0;
      for (var j = 0; j < g.length; j++) {
        ng[j] ^= g[j];
        ng[j + 1] ^= gfMul(g[j], GF_EXP[i]);
      }
      g = ng;
    }
    return g;
  }

  function rsEncode(data, nsym) {
    var gen = rsGenPoly(nsym);
    var res = new Array(data.length + nsym);
    for (var i = 0; i < res.length; i++) res[i] = 0;
    for (var i = 0; i < data.length; i++) res[i] = data[i];

    for (var i = 0; i < data.length; i++) {
      var coef = res[i];
      if (coef !== 0) {
        for (var j = 0; j < gen.length; j++) {
          res[i + j] ^= gfMul(gen[j], coef);
        }
      }
    }
    return res.slice(data.length);
  }

  // --- QR Code version/capacity tables ---
  // EC codewords counts per version for error correction level M
  var EC_CODEWORDS_M = [
    0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26,
    30, 22, 22, 24, 24, 28, 28, 26, 26, 26
  ];

  // Total data codewords per version for EC level M
  var DATA_CODEWORDS_M = [
    0, 16, 28, 44, 64, 86, 108, 124, 154, 182, 216,
    254, 290, 334, 365, 415, 453, 507, 563, 627, 669
  ];

  // Number of EC blocks for level M
  var EC_BLOCKS_M = [
    0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5,
    5, 8, 9, 9, 10, 10, 11, 13, 14, 16
  ];

  // Alignment pattern positions
  var ALIGN_POSITIONS = [
    [],
    [],
    [6, 18],
    [6, 22],
    [6, 26],
    [6, 30],
    [6, 34],
    [6, 22, 38],
    [6, 24, 42],
    [6, 26, 46],
    [6, 28, 50],
    [6, 30, 54],
    [6, 32, 58],
    [6, 34, 62],
    [6, 26, 46, 66],
    [6, 26, 48, 70],
    [6, 26, 50, 74],
    [6, 30, 54, 78],
    [6, 30, 56, 82],
    [6, 30, 58, 86],
    [6, 34, 62, 90]
  ];

  // --- Byte mode encoding ---
  function encodeData(text) {
    var bytes = [];
    for (var i = 0; i < text.length; i++) {
      var c = text.charCodeAt(i);
      if (c < 128) {
        bytes.push(c);
      } else if (c < 2048) {
        bytes.push((c >> 6) | 192);
        bytes.push((c & 63) | 128);
      } else {
        bytes.push((c >> 12) | 224);
        bytes.push(((c >> 6) & 63) | 128);
        bytes.push((c & 63) | 128);
      }
    }
    return bytes;
  }

  function selectVersion(dataLen) {
    // Byte mode: 4 bits mode + 8/16 bits count + data
    for (var v = 1; v <= 20; v++) {
      var countBits = v <= 9 ? 8 : 16;
      var totalBits = 4 + countBits + dataLen * 8;
      var totalCodewords = DATA_CODEWORDS_M[v];
      if (totalBits <= totalCodewords * 8) return v;
    }
    return -1; // Too large
  }

  function buildDataCodewords(text) {
    var dataBytes = encodeData(text);
    var version = selectVersion(dataBytes.length);
    if (version < 0) throw new Error('Data too long for QR code');

    var countBits = version <= 9 ? 8 : 16;
    var totalDataCodewords = DATA_CODEWORDS_M[version];

    // Build bit stream
    var bits = [];
    function pushBits(val, len) {
      for (var i = len - 1; i >= 0; i--) {
        bits.push((val >> i) & 1);
      }
    }

    // Mode indicator: byte mode = 0100
    pushBits(4, 4);
    // Character count
    pushBits(dataBytes.length, countBits);
    // Data
    for (var i = 0; i < dataBytes.length; i++) {
      pushBits(dataBytes[i], 8);
    }
    // Terminator
    var remaining = totalDataCodewords * 8 - bits.length;
    pushBits(0, Math.min(4, remaining));

    // Byte-align
    while (bits.length % 8 !== 0) bits.push(0);

    // Pad bytes
    var padBytes = [0xEC, 0x11];
    var pi = 0;
    while (bits.length < totalDataCodewords * 8) {
      pushBits(padBytes[pi % 2], 8);
      pi++;
    }

    // Convert to codewords
    var codewords = [];
    for (var i = 0; i < bits.length; i += 8) {
      var byte = 0;
      for (var j = 0; j < 8; j++) byte = (byte << 1) | bits[i + j];
      codewords.push(byte);
    }

    return { version: version, codewords: codewords };
  }

  function addErrorCorrection(version, dataCodewords) {
    var ecCodewordsPerBlock = EC_CODEWORDS_M[version];
    var numBlocks = EC_BLOCKS_M[version];
    var totalData = DATA_CODEWORDS_M[version];
    var shortBlockLen = Math.floor(totalData / numBlocks);
    var longBlocks = totalData % numBlocks;

    var blocks = [];
    var ecBlocks = [];
    var offset = 0;

    for (var b = 0; b < numBlocks; b++) {
      var blockLen = shortBlockLen + (b >= numBlocks - longBlocks ? 1 : 0);
      var block = dataCodewords.slice(offset, offset + blockLen);
      blocks.push(block);
      ecBlocks.push(rsEncode(block, ecCodewordsPerBlock));
      offset += blockLen;
    }

    // Interleave data blocks
    var result = [];
    var maxDataLen = shortBlockLen + (longBlocks > 0 ? 1 : 0);
    for (var i = 0; i < maxDataLen; i++) {
      for (var b = 0; b < numBlocks; b++) {
        if (i < blocks[b].length) result.push(blocks[b][i]);
      }
    }

    // Interleave EC blocks
    for (var i = 0; i < ecCodewordsPerBlock; i++) {
      for (var b = 0; b < numBlocks; b++) {
        result.push(ecBlocks[b][i]);
      }
    }

    return result;
  }

  // --- QR Matrix construction ---
  function createMatrix(version) {
    var size = version * 4 + 17;
    var matrix = [];
    var reserved = [];
    for (var y = 0; y < size; y++) {
      matrix[y] = new Array(size);
      reserved[y] = new Array(size);
      for (var x = 0; x < size; x++) {
        matrix[y][x] = 0;
        reserved[y][x] = false;
      }
    }
    return { matrix: matrix, reserved: reserved, size: size };
  }

  function placeFinderPattern(m, row, col) {
    for (var r = -1; r <= 7; r++) {
      for (var c = -1; c <= 7; c++) {
        var y = row + r, x = col + c;
        if (y < 0 || y >= m.size || x < 0 || x >= m.size) continue;
        var inOuter = (r === 0 || r === 6 || c === 0 || c === 6);
        var inInner = (r >= 2 && r <= 4 && c >= 2 && c <= 4);
        var inBorder = (r === -1 || r === 7 || c === -1 || c === 7);
        m.matrix[y][x] = (inOuter || inInner) && !inBorder ? 1 : 0;
        m.reserved[y][x] = true;
      }
    }
  }

  function placeAlignmentPattern(m, row, col) {
    for (var r = -2; r <= 2; r++) {
      for (var c = -2; c <= 2; c++) {
        var y = row + r, x = col + c;
        if (m.reserved[y][x]) return; // Skip if overlaps finder
      }
    }
    for (var r = -2; r <= 2; r++) {
      for (var c = -2; c <= 2; c++) {
        var y = row + r, x = col + c;
        var isEdge = (Math.abs(r) === 2 || Math.abs(c) === 2);
        var isCenter = (r === 0 && c === 0);
        m.matrix[y][x] = (isEdge || isCenter) ? 1 : 0;
        m.reserved[y][x] = true;
      }
    }
  }

  function placeTimingPatterns(m) {
    for (var i = 8; i < m.size - 8; i++) {
      var val = (i % 2 === 0) ? 1 : 0;
      if (!m.reserved[6][i]) {
        m.matrix[6][i] = val;
        m.reserved[6][i] = true;
      }
      if (!m.reserved[i][6]) {
        m.matrix[i][6] = val;
        m.reserved[i][6] = true;
      }
    }
  }

  function reserveFormatArea(m) {
    // Around top-left finder
    for (var i = 0; i <= 8; i++) {
      if (!m.reserved[8][i]) m.reserved[8][i] = true;
      if (!m.reserved[i][8]) m.reserved[i][8] = true;
    }
    // Around top-right finder
    for (var i = m.size - 8; i < m.size; i++) {
      if (!m.reserved[8][i]) m.reserved[8][i] = true;
    }
    // Around bottom-left finder
    for (var i = m.size - 7; i < m.size; i++) {
      if (!m.reserved[i][8]) m.reserved[i][8] = true;
    }
    // Dark module
    m.matrix[m.size - 8][8] = 1;
    m.reserved[m.size - 8][8] = true;
  }

  // Version info (for versions >= 7)
  var VERSION_INFO = [
    0, 0, 0, 0, 0, 0, 0,
    0x07C94, 0x085BC, 0x09A99, 0x0A4D3,
    0x0BBF6, 0x0C762, 0x0D847, 0x0E60D,
    0x0F928, 0x10B78, 0x1145D, 0x12A17,
    0x13532, 0x149A6
  ];

  function placeVersionInfo(m, version) {
    if (version < 7) return;
    var bits = VERSION_INFO[version];
    for (var i = 0; i < 18; i++) {
      var bit = (bits >> i) & 1;
      var r = Math.floor(i / 3);
      var c = m.size - 11 + (i % 3);
      m.matrix[r][c] = bit;
      m.reserved[r][c] = true;
      m.matrix[c][r] = bit;
      m.reserved[c][r] = true;
    }
  }

  function placeDataBits(m, dataBits) {
    var bitIdx = 0;
    var upward = true;

    for (var right = m.size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5; // Skip timing column

      var rows = upward
        ? range(m.size - 1, -1, -1)
        : range(0, m.size, 1);

      for (var ri = 0; ri < rows.length; ri++) {
        var y = rows[ri];
        for (var dx = 0; dx <= 1; dx++) {
          var x = right - dx;
          if (m.reserved[y][x]) continue;
          if (bitIdx < dataBits.length) {
            m.matrix[y][x] = dataBits[bitIdx];
            bitIdx++;
          }
        }
      }
      upward = !upward;
    }
  }

  function range(start, end, step) {
    var arr = [];
    if (step > 0) {
      for (var i = start; i < end; i += step) arr.push(i);
    } else {
      for (var i = start; i > end; i += step) arr.push(i);
    }
    return arr;
  }

  // --- Masking ---
  var MASK_FUNCTIONS = [
    function (r, c) { return (r + c) % 2 === 0; },
    function (r, c) { return r % 2 === 0; },
    function (r, c) { return c % 3 === 0; },
    function (r, c) { return (r + c) % 3 === 0; },
    function (r, c) { return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0; },
    function (r, c) { return ((r * c) % 2 + (r * c) % 3) === 0; },
    function (r, c) { return ((r * c) % 2 + (r * c) % 3) % 2 === 0; },
    function (r, c) { return ((r + c) % 2 + (r * c) % 3) % 2 === 0; }
  ];

  function applyMask(m, maskIdx) {
    var fn = MASK_FUNCTIONS[maskIdx];
    for (var y = 0; y < m.size; y++) {
      for (var x = 0; x < m.size; x++) {
        if (!m.reserved[y][x] && fn(y, x)) {
          m.matrix[y][x] ^= 1;
        }
      }
    }
  }

  // Format info bits for EC level M (01) and each mask
  var FORMAT_BITS_M = [
    0x5412, 0x5125, 0x5E7C, 0x5B4B,
    0x45F9, 0x40CE, 0x4F97, 0x4AA0,
    0x77C4, 0x72F3, 0x7DAA, 0x789D,
    0x662F, 0x6318, 0x6C41, 0x6976
  ];

  function placeFormatBits(m, maskIdx) {
    var bits = FORMAT_BITS_M[maskIdx];

    // Horizontal strip (row 8)
    var hPositions = [0, 1, 2, 3, 4, 5, 7, 8, m.size - 8, m.size - 7, m.size - 6, m.size - 5, m.size - 4, m.size - 3, m.size - 2, m.size - 1];
    for (var i = 0; i < 15; i++) {
      m.matrix[8][hPositions[i]] = (bits >> (14 - i)) & 1;
    }

    // Vertical strip (column 8)
    var vPositions = [m.size - 1, m.size - 2, m.size - 3, m.size - 4, m.size - 5, m.size - 6, m.size - 7, m.size - 8, 7, 5, 4, 3, 2, 1, 0];
    for (var i = 0; i < 15; i++) {
      m.matrix[vPositions[i]][8] = (bits >> (14 - i)) & 1;
    }
  }

  // Penalty scoring
  function scorePenalty(matrix, size) {
    var score = 0;

    // Rule 1: runs of same color
    for (var y = 0; y < size; y++) {
      var run = 1;
      for (var x = 1; x < size; x++) {
        if (matrix[y][x] === matrix[y][x - 1]) {
          run++;
          if (run === 5) score += 3;
          else if (run > 5) score += 1;
        } else {
          run = 1;
        }
      }
    }
    for (var x = 0; x < size; x++) {
      var run = 1;
      for (var y = 1; y < size; y++) {
        if (matrix[y][x] === matrix[y - 1][x]) {
          run++;
          if (run === 5) score += 3;
          else if (run > 5) score += 1;
        } else {
          run = 1;
        }
      }
    }

    // Rule 2: 2x2 blocks
    for (var y = 0; y < size - 1; y++) {
      for (var x = 0; x < size - 1; x++) {
        var v = matrix[y][x];
        if (v === matrix[y][x + 1] && v === matrix[y + 1][x] && v === matrix[y + 1][x + 1]) {
          score += 3;
        }
      }
    }

    return score;
  }

  // --- Main generation ---
  function generateQR(text) {
    var encoded = buildDataCodewords(text);
    var version = encoded.version;
    var codewords = addErrorCorrection(version, encoded.codewords);

    // Convert to bits
    var dataBits = [];
    for (var i = 0; i < codewords.length; i++) {
      for (var b = 7; b >= 0; b--) {
        dataBits.push((codewords[i] >> b) & 1);
      }
    }

    // Add remainder bits
    var remainderBits = [0, 0, 7, 7, 7, 7, 7, 0, 0, 0, 0, 0, 0, 0, 3, 3, 3, 3, 3, 3, 4][version] || 0;
    for (var i = 0; i < remainderBits; i++) dataBits.push(0);

    // Try all masks, pick best
    var bestMask = 0;
    var bestScore = Infinity;
    var bestMatrix = null;

    for (var mask = 0; mask < 8; mask++) {
      var m = createMatrix(version);

      // Place patterns
      placeFinderPattern(m, 0, 0);
      placeFinderPattern(m, 0, m.size - 7);
      placeFinderPattern(m, m.size - 7, 0);

      var alignPos = ALIGN_POSITIONS[version];
      for (var i = 0; i < alignPos.length; i++) {
        for (var j = 0; j < alignPos.length; j++) {
          placeAlignmentPattern(m, alignPos[i], alignPos[j]);
        }
      }

      placeTimingPatterns(m);
      reserveFormatArea(m);
      placeVersionInfo(m, version);
      placeDataBits(m, dataBits);
      applyMask(m, mask);
      placeFormatBits(m, mask);

      var score = scorePenalty(m.matrix, m.size);
      if (score < bestScore) {
        bestScore = score;
        bestMask = mask;
        bestMatrix = m;
      }
    }

    return bestMatrix;
  }

  // --- SVG output ---
  function generateQRCodeSVG(text, options) {
    options = options || {};
    var size = options.size || 200;
    var fgColor = options.fgColor || '#000000';
    var bgColor = options.bgColor || '#ffffff';
    var quietZone = options.quietZone !== undefined ? options.quietZone : 4;

    var qr = generateQR(text);
    var modules = qr.size;
    var totalModules = modules + quietZone * 2;
    var moduleSize = size / totalModules;

    var svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + size + ' ' + size + '" width="' + size + '" height="' + size + '">';
    svg += '<rect width="' + size + '" height="' + size + '" fill="' + bgColor + '"/>';

    for (var y = 0; y < modules; y++) {
      for (var x = 0; x < modules; x++) {
        if (qr.matrix[y][x]) {
          var px = (x + quietZone) * moduleSize;
          var py = (y + quietZone) * moduleSize;
          svg += '<rect x="' + px.toFixed(2) + '" y="' + py.toFixed(2) + '" width="' + moduleSize.toFixed(2) + '" height="' + moduleSize.toFixed(2) + '" fill="' + fgColor + '"/>';
        }
      }
    }

    svg += '</svg>';
    return svg;
  }

  // Export
  root.generateQRCodeSVG = generateQRCodeSVG;
  root.generateQR = generateQR;

})(typeof window !== 'undefined' ? window : this);
