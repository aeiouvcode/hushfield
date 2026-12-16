# fix/legibility

Legibility work on the three-place page, branched from `c7cefa7` (the tip that scored 9.5
on phone layout) and carrying only the changes that make the existing page read.

Carried, in order: `b56c4a1` bottom-up scrim behind the caption and the place row, darker
wordmark, heavier sound glyph; `ac7ab38` wordmark 24px so the 3:1 large-text floor applies;
`110ab63` 13px floor for the tab labels, the caption note and the sound label; `d73e832`
opaque sound pill `#f2dfcc` and an inline favicon; the inactive place labels made opaque
`#e8d3ba`, chosen against the brightest ground patch the row can sit over.

The scrim is what makes the ink possible: without it the brightest patch under the place
row measures L 0.370 and no cream ink clears 4.5:1 against it.

## The five extra places are parked, not discarded

`fix/desktop-legibility` adds five more places in `357759d`, with per-place audio beds,
per-scene wordmark ink and a four-plus-four wrapped row in the commits after it. That is
content rather than legibility, it was never ordered, and the page that shipped has three
places, so it does not belong on this branch.

Nothing has been deleted. If the extra places are ever wanted, that branch still has them
with the audio work and the per-scene inks intact.
