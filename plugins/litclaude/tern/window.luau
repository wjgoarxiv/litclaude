--!strict
-- Reads the focused pane's file once a second and keeps the LIT card in the widget bar while there is something to show.
-- A pane without a LIT chat has no card and no room kept for one. Nothing here may fail loudly: a file that cannot be
-- read is no file.

local panefile = require("./panefile")
local facts = require("./facts")

local ROW = 20 -- px; the same number stands in card.css
local MAX_BYTES = 64 * 1024

-- The bar has 26 px of its own; `--tn-wg-lift` is Tern's own variable for more. Were it renamed, the bar would stay one
-- row high, and so would the card. A low window keeps one row, and so does the dock layout, whose bar is the title bar.
local ROOM = [[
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
local height = -1
local raw: string? = nil
local record: any = nil

local function room(rows: number)
	if rows ~= height then
		height = rows
		tern.css("room", if rows < 0 then "" else string.format(ROOM, math.max(0, rows * ROW - ROW)))
	end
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
	local pane = cx.session:focused()
	local ok, text = false, nil
	if pane then
		ok, text = pcall(tern.fs.read, panefile(pane), MAX_BYTES)
	end
	local current: string? = if ok then text else nil
	local changed = current ~= raw
	if changed then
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

tern.on("focus", function(_, cx)
	pcall(look, cx)
end)
tern.timer(0, tick)
