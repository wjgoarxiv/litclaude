--!strict
-- How wide the card is and how much Tern enlarges it. Tern draws a chat for a 13 px font and zooms the part with the input
-- by the font size over 13. The card stands in that part and grows with it; what stands beside the part needs the number.

export type Fit = {
	zoom: number,
	wide: string, -- the width of the card, beside the input's part
	inner: string, -- the same inside the part, which Spine makes wider
	right: string, -- the margin at its right in there; `auto` puts it in the middle
	most: number, -- px the card gets at most, before the zoom
	beside: number, -- px of a pane that the card leaves free, before the zoom
	row: number, -- px of a pane that a row of the status line leaves free at least, both ends, before the zoom
	past: number, -- px between the end of the input's part and the place where that line has to end
	inset: string?, -- how much further right than `wide` the card begins
	face: string?, -- the fonts the user chose for the terminal, as a list for a picture; nil for Tern's own
}

-- On a phone nothing tells the font size, so there the card keeps its own size.
local PHONE: Fit = { zoom = 1, wide = "min(720px, 100% - 24px)", inner = "min(calc(720px / var(--sf-zoom, 1)), 100% - 24px)", right = "auto", most = 720, beside = 44, row = 44, past = 12 }
local PADDING = 20 -- px between a pane and its chat, both sides
local SIDE = 16 -- px between the status line and an end of its pane, before the zoom

-- Each chat look of Tern (Settings, Chat style and Chat width) has its own room for the input. The card ends 8 px before it.
local function of(look: any, width: any, font: any): Fit
	local step = if width == "Wide" then 2 elseif width == "Full" then 3 else 1
	local zoom = (tonumber(font) or 13) / 13
	local past = SIDE - PADDING / 2 / zoom -- Tern does not zoom the padding
	if look == "Console" then
		-- Its input begins right of its column: by three of the terminal's letters, less 12 px. Both end at the same place. So
		-- the input's middle, which a long status line has too, is some 6 px right of the pane's.
		return { zoom = zoom, wide = "min(1040px, 100%)", inner = "calc(min(1040px, 100%) - var(--cn-gut, 12px) + 12px)", right = "max(0px, (100% - 1040px) / 2)", most = 1028, beside = PADDING + 12, row = 2 * SIDE + 12, past = past, inset = "3ch - 12px" }
	elseif look == "Spine" then
		local most = ({ 824, 1144, 9999 })[step]
		return { zoom = zoom, wide = string.format("min(%dpx, 100%% - 2 * max(16px, min(40px, 4%%)) - 16px)", most), inner = "calc(100% - 2 * var(--sp-side) - 16px)", right = "auto", most = most, beside = PADDING + 96, row = 2 * SIDE, past = past + PADDING / 2 }
	end
	local most = ({ 720, 840, 9999 })[step]
	local wide = string.format("min(%s, 100%% - 32px)", if step == 3 then "max(720px, 100% - 160px)" else most .. "px")
	return { zoom = zoom, wide = wide, inner = wide, right = "auto", most = most, beside = PADDING + (if step == 3 then 160 else 32), row = 2 * SIDE, past = past }
end

-- The font setting is one name or a list of them, and may hold anything. A picture takes a quoted name without an escape,
-- so a name with a backslash or with both kinds of quotes is left out.
local function face(value: any): string?
	local names = {}
	for name in string.gmatch(if type(value) == "string" then value else "", "[^,]+") do
		name = string.match(name, "^%s*(.-)%s*$") :: string
		name = string.match(name, '^"(.*)"$') or string.match(name, "^'(.*)'$") or name
		local quote = if string.find(name, "'") then '"' else "'"
		if name ~= "" and #name <= 100 and #names < 8 and utf8.len(name) and not string.find(name, "[%c\\]") and not string.find(name, quote, 1, true) then
			table.insert(names, if name == "monospace" then name else quote .. name .. quote)
		end
	end
	return if #names > 0 then table.concat(names, ", ") else nil
end

local function read(settings: any): Fit
	local function get(key: string): any
		local ok, value = pcall(settings.get, settings, key)
		return if ok then value else nil
	end
	local fit = of(get("surface_chat"), get("chat_width"), get("ui_font_size") or get("font_size"))
	fit.face = face(get("font_family"))
	return fit
end

return { of = of, read = read, face = face, PHONE = PHONE }
