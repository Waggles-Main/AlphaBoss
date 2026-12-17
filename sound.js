// Sound, through Howler.js. shared.js declares `sounds`; this file fills it.
// Paths match the folder's exact case: GitHub Pages is case-sensitive.
if (typeof Howl !== 'undefined') {
    Object.assign(sounds, {
        background: new Howl({ src: ['Sounds/background.wav'], loop: true, volume: 0.3, html5: true }),
        tileHover: new Howl({ src: ['Sounds/tilehover.mp3'], volume: 0.5 }),
        tileClick: new Howl({ src: ['Sounds/tileclick.wav'], volume: 0.7 }),
        success: new Howl({ src: ['Sounds/success.wav'], volume: 0.8 }),
        error: new Howl({ src: ['Sounds/error.wav'], volume: 0.6 }),
        button: new Howl({ src: ['Sounds/button.ogg'], volume: 0.6 }),
    });
    applySavedVolumes();
}
