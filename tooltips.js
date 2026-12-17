/**
 * Color the numbers in a glyph or item description. Takes text that is
 * already HTML-escaped and returns HTML.
 *   +N Points  blue     +N Mult  red     ×N Mult  purple     $N  orange
 */
function colorizeTooltipText(text) {
    return String(text)
        .replace(/(\+\d+\s*Mult)/gi, '<span class="tooltip-mult-color">$1</span>')
        .replace(/(\+\d+\s*(?:Points|Value|Chips))/gi, '<span class="tooltip-value-color">$1</span>')
        .replace(/(×\d+(?:\.\d+)?(?:\s*Mult)?)/g, '<span class="tooltip-mult-mult-color">$1</span>')
        .replace(/(-?\$\d+)/g, '<span class="tooltip-money-color">$1</span>');
}
