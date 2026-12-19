'use strict';
/** shell.js — explorer view: shared page furniture.
 *  dumb: data in, html out. ported from gen-suno-static.py shell()
 *  + index.html header. */
const { esc } = require('../../../host');

const GLYPH_STRIP = '<div class="glyphstrip" aria-hidden="true">'
  + '<span style="left:3%;top:12%;color:var(--green)">0 1 Æ &amp;</span>'
  + '<span style="right:4%;top:22%;color:var(--magenta)">{ ? } Ø ß</span>'
  + '<span style="left:6%;top:64%;color:var(--cyan)">£ 0 1 Æ</span>'
  + '<span style="right:5%;top:74%;color:var(--green)">&amp; { } ?</span>'
  + '<span style="left:2%;bottom:4%;color:var(--magenta)">01 Æ &amp;</span>'
  + '<span style="right:3%;bottom:6%;color:var(--cyan)">Ø ß £ 1</span></div>';

function chrome(bodyHtml, kicker) {
  return '<div class="pulse" aria-hidden="true"></div>\n'
    + '<div class="scanlines" aria-hidden="true"></div>\n'
    + GLYPH_STRIP
    + '\n<div class="wrap">\n<header>\n'
    + `<p class="kicker">${esc(kicker || 'ozmos · suno catalog')}</p>\n`
    + '<p class="small"><a href="/">suno explorer</a> · '
    + '<a href="/tracks/">all tracks — plain index</a> · '
    + '<a href="/lyrics">drive lyrics</a> · '
    + '<a href="/youtube">youtube</a></p>\n</header>\n<main>\n'
    + bodyHtml
    + '\n</main>\n<footer>server-rendered from the catalog database — '
    + 'same data as the javascript explorer, readable with javascript '
    + 'off. every link above is a plain link. data: '
    + '<a href="/api/songs.json">songs.json</a></footer>\n</div>';
}

const HEAD_EXTRA = '<link rel="stylesheet" href="/assets/explorer.css" />\n'
  + '<link rel="apple-touch-icon" href="/assets/apple-touch-icon.png" />';

module.exports = { chrome, HEAD_EXTRA };
