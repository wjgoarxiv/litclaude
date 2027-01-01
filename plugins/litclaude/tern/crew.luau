--!strict
-- The list in Tern's sidebar: each Claude chat and the helpers under it. roster.luau makes the model.

local MARK = { ask = "?", failed = "!", done = "✓", work = "", rest = "" }
local SAYS = { ask = "waits for you", failed = "failed", done = "finished", work = "works", rest = "rests" }
local AGAIN_MS = 60 * 1000 -- how long a list that could not be drawn rests
local FORGET_MS = 60 * 60 * 1000 -- a failure after this is a new one

local kit = tern.kit
local view: any, place = nil, ""
-- A view that failed once draws nothing any more, so each try has its own, in a place of its own.
local function stage(ui: any, name: string)
	view, place = kit.view(), name
	ui.el(place, "", "div")
end

local function draw(ui: any, model: any)
	-- Tern gives the terminal's font to its terminals only, so the model brings it (fit.luau has quoted the names).
	local font = if model.font then model.font .. ", var(--mono)" else nil
	view.render(ui, place, nil, function(root)
		local head = kit.el(root, "head", "button", { class = "head", ["--lit-font"] = font, on = { click = function(ui)
			ui.send("head", "fold", "")
		end }, ["aria-expanded"] = if model.folded then "false" else "true" })
		kit.el(head, "lit", "span", { class = "lit", text = "LIT" })
		kit.el(head, "of", "span", { class = "of", text = "claude" })
		kit.el(head, "sum", "span", { class = if model.asks > 0 then "sum ask" else "sum", text = model.sum, title = model.tip })
		kit.el(head, "chev", "span", { class = if model.folded then "chev" else "chev open", icon = "chev-r" })
		if model.folded then
			return
		end
		local list = kit.el(root, "list", "div", { class = "list", ["--lit-font"] = font })
		for _, chat in model.chats do
			local box = kit.el(list, "c" .. chat.pane, "div", { class = "chat " .. chat.mood .. (if chat.here then " here" else "") })
			local row = kit.el(box, "go", "button", { class = "row", on = { click = function(ui)
				ui.send("list", "go", tostring(chat.pane))
			end }, title = chat.name .. " · " .. SAYS[chat.mood] .. (if chat.time then " · " .. chat.time else "") })
			kit.el(row, "mark", "span", { class = "mark", text = MARK[chat.mood] })
			-- The blocked rows of a plan stand after its count. Without room for them and the whole name they wrap out of sight.
			local fits = if chat.stuck then kit.el(row, "fits", "span", { class = "fits" }) else nil
			local main = if fits then kit.el(fits, "main", "span", { class = "main" }) else row
			kit.el(main, "name", "span", { class = "name", text = chat.name })
			if chat.full then
				local full = kit.el(main, "full", "span", { class = "full", title = "The context is " .. chat.full .. "% full" })
				kit.el(full, "warn", "span", { class = "warn", icon = "warn" })
				kit.el(full, "percent", "span", { text = chat.full .. "%" })
			end
			if chat.count then
				kit.el(main, "count", "span", { class = "count", text = chat.count })
			end
			if fits then
				kit.el(fits, "stuck", "span", { class = "stuck", text = "· " .. chat.stuck })
			end
			if chat.line or chat.usual then
				local line = kit.el(box, "line", "div", { class = "line" })
				kit.el(line, "says", "span", { class = "says", text = chat.line or "", title = chat.line })
				if chat.usual then
					kit.el(line, "usual", "span", { class = "usual", text = chat.usual })
				end
				if chat.time then
					kit.el(line, "ago", "span", { class = "ago", text = chat.time })
				end
			end
			if #chat.helpers > 0 then
				local crew = kit.el(box, "crew", "div", { class = "crew" })
				for _, one in chat.helpers do
					local helper = kit.el(crew, "h" .. one.id, "div", { class = if one.runs then "helper runs" else "helper back", title = one.name .. (if one.task then " · " .. one.task else "") })
					kit.el(helper, "dot", "span", { class = "dot", text = if one.runs then "" else "✓" })
					kit.el(helper, "what", "span", { class = "what", text = one.task or one.name })
					if one.time then
						kit.el(helper, "time", "span", { class = "time", text = one.time })
					end
					if one.runs then
						kit.el(helper, "who", "span", { class = "who", text = (if one.task then one.name else "") .. (if one.tool then (if one.task then " · " else "") .. one.tool else "") })
					end
				end
				if chat.more > 0 then
					kit.el(crew, "more", "div", { class = "more", text = "+" .. chat.more .. " more" })
				end
			end
		end
	end)
end

-- Tern takes a list away whose update failed and tells the window nothing. So the first failure only leaves the place empty
-- for a minute; when the next try fails too, Tern may have it.
local last: any, failed, rests = nil, false, false
local function try(ui: any, model: any)
	last = model
	if rests then
		return
	elseif failed then
		draw(ui, model)
	elseif not pcall(draw, ui, model) then
		failed, rests = true, true
		ui.remove(place)
		stage(ui, "again")
		ui.after(AGAIN_MS, function(later)
			rests = false
			try(later, last)
		end)
		ui.after(FORGET_MS, function()
			failed = false
		end)
	end
end

return {
	mount = function(ui, model)
		stage(ui, "first")
		try(ui, model)
	end,
	update = try,
	event = function(ui, ev)
		view.event(ui, ev)
	end,
}
