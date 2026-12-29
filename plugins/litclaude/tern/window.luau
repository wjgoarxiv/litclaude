--!strict
-- Reads a chat pane's file once a second and keeps the LIT card in the widget bar, under that pane, while there is something
-- to show. A tab without a LIT chat has no card and no room kept for one. Nothing here may fail loudly: a file that cannot be
-- read is no file.

local panefile = require("./panefile")
local facts = require("./facts")

local ROW = 20 -- px; the same number stands in card.css
local AIR = 6 -- px above and below the card, beside what the bar itself leaves
local MAX_BYTES = 64 * 1024

-- The bar has 26 px of its own; `--tn-wg-lift` is Tern's own variable for more. Were it renamed, the bar would stay one
-- row high, and so would the card. A low window keeps one row, and so does the dock layout, whose bar is the title bar.
local ROOM = [[
html.tn-widgets { --litclaude-at: %.4f; --litclaude-share: %.4f; }
html.tn-widgets:not(.lay-dock) { --litclaude-room: %dpx; --tn-wg-lift: calc(var(--litclaude-room) * var(--tn-zoom, 1)); }
@media (max-height: 519px) { html.tn-widgets:not(.lay-dock) { --litclaude-room: 0px; } }
html.tn-widgets #widgetbar:has(.plugin-mount[data-plugin='litclaude']):not(.editing) {
	align-items: stretch; padding-bottom: 0;
	.wg-row { height: 100%%; }
}
]]

local folded = false
pcall(function()
	folded = tern.kv.get("folded") == true
end)

local shown: { [string]: any }? = nil
local sheet = ""
local kept: number? = nil -- the pane the card is of
local at, share = 0.5, 1 -- where that pane stands: its middle and its width, of the whole
local raw: string? = nil
local record: any = nil

local function room(rows: number)
	local css = if rows < 0 then "" else string.format(ROOM, at, share, if rows == 0 then 0 else (rows - 1) * ROW + AIR)
	if css ~= sheet then
		sheet = css
		tern.css("room", css)
	end
end

-- The left edge and the width of a pane in the split tree, as parts of the whole.
local function place(tree: any, pane: number, left: number, width: number): (number?, number?)
	if tree.pane then
		if tree.pane == pane then
			return left, width
		end
		return nil, nil
	end
	local first = if tree.split == "right" then width * tree.ratio else width
	local x, w = place(tree[1], pane, left, first)
	if x then
		return x, w
	end
	if tree.split == "right" then
		return place(tree[2], pane, left + first, width - first)
	end
	return place(tree[2], pane, left, width)
end

local function read(pane: number?): string?
	local ok, text = pcall(function()
		return tern.fs.read(panefile(pane), MAX_BYTES)
	end)
	return if ok then text else nil
end

-- The focused pane's file. From a shell or a file beside the chat the card stays, or the whole window would jump at every
-- change of focus; another chat has its own card, or none.
local function chosen(session: any): (number?, string?)
	local pane = session:focused()
	local text = if pane then read(pane) else nil
	if text or pane == nil or kept == nil or kept == pane then
		return pane, text
	end
	local info = session:pane(pane)
	if (info and info.kind == "agent") or session:tab_of(kept) ~= session:tab_of(pane) then
		return pane, nil
	end
	return kept, read(kept)
end

-- Without a card its room goes too, or the user's own widgets would keep an empty strip.
local function hide()
	if shown then
		shown = nil
		tern.ui.unmount("card")
		room(-1)
		tern.chrome.refresh()
	end
end

local event

local function show(model: { [string]: any }?)
	if model == nil then
		hide()
		return
	end
	model.folded = folded
	room(if folded then 0 else 5 + #model.helpers)
	if shown then
		tern.ui.update("card", model)
	else
		tern.ui.mount("card", { ui = "card", slot = "statusbar.widget", model = model, event = event, closed = hide })
		-- Tern opens and closes its bar on a redraw only.
		tern.chrome.refresh()
	end
	shown = model
end

function event(ev: { ev: string })
	if ev.ev == "fold" and shown then
		folded = not folded
		pcall(tern.kv.set, "folded", folded)
		show(table.clone(shown))
	end
end

local function look(cx: any)
	local pane, current = chosen(cx.session)
	kept = if current then pane else nil
	local tab = if kept then cx.session:tab_of(kept) else nil
	local tree = if tab then cx.session:layout(tab) else nil
	local left, width = nil, nil
	if tree and not tree.zoomed then
		left, width = place(tree.root, kept :: number, 0, 1)
	end
	width = width or 1
	local middle = (left or 0) + width / 2
	local changed = current ~= raw or middle ~= at or width ~= share
	at, share = middle, width
	if current ~= raw then
		raw = current
		local good, decoded = pcall(tern.json.decode, current or "null")
		record = if good then decoded else nil
	end
	-- An unchanged file needs a new look only for its clocks and its age.
	local now = os.time()
	if changed or shown and (shown.clocks or facts.old(record, now)) then
		show(facts.of(record, now))
	end
end

local function tick(cx: any)
	pcall(look, cx)
	tern.timer(1000, tick)
end

for _, event_name in { "focus", "split_resized" } do
	tern.on(event_name, function(_, cx)
		pcall(look, cx)
	end)
end
tern.timer(0, tick)
