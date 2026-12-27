/* Five gallery-ready pixel gradient plates. Classic script: window.PIXEL_GRADIENT_EXAMPLES */
(function (root) {
  'use strict';

  var examples = [
    {
      id: 'indigo-dusk',
      index: '01',
      name: 'Indigo Dusk',
      form: 'tiles',
      formLabel: 'Tile mosaic',
      rule: 'field → colour band',
      blurb: 'A navy mass rolls over lilac terraces while a warm front opens at the left.',
      loopLabel: '12s loop',
      seed: 11,
      loop: 12,
      startAt: 0.08,
      cols: 30,
      background: '#b9b9ea',
      ramp: ['#fbe6d4', '#f4b28f', '#ea8a62', '#d9c7e6', '#a3a3e8', '#6c81df', '#3f58bd', '#263b93', '#142260'],
      field: {
        bias: 0.48, contrast: 0.92, warp: 0.075, grain: 0.035,
        blobs: [
          { x: 0.67, y: 0.30, rx: 0.44, ry: 0.40, amp: 1.05, orbit: 0.055, phase: 0.4, pulse: 0.08, falloff: 1.6 },
          { x: 0.17, y: 0.56, rx: 0.32, ry: 0.15, amp: -0.95, orbit: 0.075, phase: 1.4, pulse: 0.12, falloff: 1.8 },
          { x: 0.86, y: 0.84, rx: 0.24, ry: 0.26, amp: 0.35, orbit: 0.04, phase: 2.2, pulse: 0.06 },
          { x: 0.06, y: 0.14, rx: 0.28, ry: 0.32, amp: -0.22, orbit: 0.035, phase: 0.3 }
        ],
        waves: [
          { amp: 0.11, kx: 1.1, ky: 0.6, phase: 1.2, speed: 1 },
          { amp: 0.08, kx: -0.8, ky: 1.3, phase: 0.2, speed: -1 }
        ]
      },
      params: { gap: 0.04, radius: 0.04, jitter: 0.02 }
    },
    {
      id: 'solar-bloom',
      index: '02',
      name: 'Solar Bloom',
      form: 'halftone',
      formLabel: 'Halftone dots',
      rule: 'field → dot radius',
      blurb: 'A gold bloom swells through a charcoal bay, ringed by ember-red dots.',
      loopLabel: '12s loop',
      seed: 23,
      loop: 12,
      startAt: 0.16,
      cols: 30,
      background: '#1b1713',
      ramp: ['#6f2a1b', '#b2341a', '#e2601c', '#f08f22', '#f8bd32', '#fbd249'],
      field: {
        bias: 0.48, contrast: 1.05, warp: 0.07, grain: 0.03,
        blobs: [
          { x: 0.54, y: 0.68, rx: 0.42, ry: 0.42, amp: 1.18, orbit: 0.045, phase: 0.8, pulse: 0.10, falloff: 1.5 },
          { x: 0.12, y: 0.30, rx: 0.42, ry: 0.30, amp: -0.98, orbit: 0.05, phase: 2.0, pulse: 0.06, falloff: 1.5 },
          { x: 0.86, y: 0.90, rx: 0.18, ry: 0.24, amp: -0.88, orbit: 0.04, phase: 0.1, pulse: 0.05 },
          { x: 0.10, y: 0.04, rx: 0.36, ry: 0.16, amp: 0.58, orbit: 0.03, phase: 1.4, pulse: 0.05 },
          { x: 0.93, y: 0.10, rx: 0.20, ry: 0.26, amp: 0.34, orbit: 0.03, phase: 2.6 }
        ],
        waves: [
          { amp: 0.10, kx: 1.0, ky: 0.8, phase: 0.6, speed: 1 },
          { amp: 0.07, kx: -0.7, ky: 1.2, phase: 2.1, speed: -1 }
        ]
      },
      params: { minRadius: 0.015, maxRadius: 0.742, radiusCurve: 0.95, jitter: 0.006, glints: true, glintAlpha: 0.55, glintSize: 0.11 }
    },
    {
      id: 'orchard-rows',
      index: '03',
      name: 'Orchard Rows',
      form: 'bars',
      formLabel: 'Capsule rows',
      rule: 'field → bar length',
      blurb: 'Capsule rows lengthen from orange pips into aubergine bricks around a cream clearing.',
      loopLabel: '8s loop',
      seed: 37,
      loop: 8,
      startAt: 0.22,
      cols: 26,
      background: '#f4e9e0',
      ramp: ['#f29a4a', '#ef7f3b', '#dc5836', '#b13a3d', '#842c45', '#5a2040', '#38142f', '#210d24'],
      field: {
        bias: 0.48, contrast: 1.0, warp: 0.07, grain: 0.03,
        blobs: [
          { x: 0.50, y: 0.96, rx: 0.78, ry: 0.34, amp: 1.02, orbit: 0.03, phase: 0.4, pulse: 0.05, falloff: 1.5 },
          { x: 0.08, y: 0.08, rx: 0.42, ry: 0.30, amp: 0.92, orbit: 0.06, phase: 1.6, pulse: 0.08, falloff: 1.5 },
          { x: 0.66, y: 0.31, rx: 0.44, ry: 0.24, amp: -0.98, orbit: 0.06, phase: 2.4, pulse: 0.06, falloff: 1.6 },
          { x: 0.93, y: 0.72, rx: 0.18, ry: 0.22, amp: -0.30, orbit: 0.03, phase: 0.5 }
        ],
        waves: [
          { amp: 0.10, kx: 0.8, ky: 1.0, phase: 0.3, speed: 1 },
          { amp: 0.06, kx: -1.1, ky: 0.6, phase: 1.7, speed: -1 }
        ]
      },
      params: { cutoff: 0.085, curve: 0.95, minWidth: 0.075, maxWidth: 0.94, minHeight: 0.16, maxHeight: 0.46, stagger: 0.5, jitter: 0.015 }
    },
    {
      id: 'rose-window',
      index: '04',
      name: 'Rose Window',
      form: 'pinwheel',
      formLabel: 'Pinwheel shards',
      rule: 'field → shard colour',
      blurb: 'Four shards per cell turn from blush and coral into a spinning aubergine heart.',
      loopLabel: '12s loop',
      seed: 41,
      loop: 12,
      startAt: 0.10,
      cols: 16,
      background: '#fde7d6',
      ramp: ['#fde7d6', '#f9c9b2', '#f3a28d', '#e57782', '#d45773', '#a43a67', '#762b59', '#4c1c49', '#2a1030'],
      field: {
        bias: 0.46, contrast: 0.72, warp: 0.065, grain: 0.03,
        blobs: [
          { x: 0.68, y: 0.55, rx: 0.36, ry: 0.42, amp: 0.92, orbit: 0.045, phase: 0.3, pulse: 0.08, falloff: 1.55 },
          { x: 0.10, y: 0.14, rx: 0.34, ry: 0.30, amp: -0.88, orbit: 0.05, phase: 1.9, pulse: 0.08, falloff: 1.6 },
          { x: 0.22, y: 0.86, rx: 0.30, ry: 0.20, amp: -0.36, orbit: 0.04, phase: 2.8 },
          { x: 0.92, y: 0.12, rx: 0.22, ry: 0.22, amp: -0.32, orbit: 0.04, phase: 0.9 }
        ],
        waves: [
          { amp: 0.10, kx: 1.2, ky: 0.7, phase: 0.4, speed: 1 },
          { amp: 0.07, kx: -0.9, ky: 1.2, phase: 1.5, speed: -1 }
        ]
      },
      params: { jitter: 0.09, quadrantBias: [0.11, -0.09, 0.12, -0.1] }
    },
    {
      id: 'low-tide',
      index: '05',
      name: 'Low Tide',
      form: 'contour',
      formLabel: 'Contour lines',
      rule: 'field → stroke weight',
      blurb: 'Thin green ink contours gather into a heavy tide pool as the field floods right.',
      loopLabel: '24s loop',
      seed: 53,
      loop: 24,
      startAt: 0.14,
      res: 80,
      background: '#f3efe4',
      ramp: ['#5d897e', '#3f7368', '#265c53', '#15453e', '#0a2e29', '#031815'],
      field: {
        bias: 0.45, contrast: 0.49, warp: 0.085, grain: 0.032,
        blobs: [
          { x: 0.92, y: 0.32, rx: 0.34, ry: 0.36, amp: 1.02, orbit: 0.05, phase: 0.7, pulse: 0.10, falloff: 1.5 },
          { x: 0.88, y: 0.88, rx: 0.30, ry: 0.26, amp: 0.78, orbit: 0.04, phase: 2.0, pulse: 0.08, falloff: 1.5 },
          { x: 0.28, y: 0.55, rx: 0.38, ry: 0.50, amp: -0.42, orbit: 0.06, phase: 1.1, pulse: 0.06, falloff: 1.5 },
          { x: 0.08, y: 0.08, rx: 0.30, ry: 0.25, amp: 0.20, orbit: 0.04, phase: 0.2 }
        ],
        waves: [
          { amp: 0.15, kx: 1.3, ky: 0.9, phase: 0.5, speed: 1 },
          { amp: 0.09, kx: -1.1, ky: 1.4, phase: 1.9, speed: -1 },
          { amp: 0.045, kx: 2.3, ky: -1.7, phase: 0.8, speed: 2 },
          { amp: 0.10, kx: 2.4, ky: 1.6, phase: 0.3, speed: 0 },
          { amp: 0.07, kx: -1.6, ky: 2.2, phase: 1.0, speed: 0 }
        ]
      },
      params: { levels: 44, power: 1.55, minWidth: 1.0, maxWidth: 5.8, widthPower: 3.0 }
    }
  ];

  if (typeof module === 'object' && module.exports) module.exports = examples;
  root.PIXEL_GRADIENT_EXAMPLES = examples;
})(typeof globalThis !== 'undefined' ? globalThis : this);
