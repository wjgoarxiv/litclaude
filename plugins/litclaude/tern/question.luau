--!strict
-- What a chat asks: the last line of its answer that ends in a question mark, or rather the last sentence of that line, as
-- plain words that fit the sidebar.

local TAIL = 8000 -- bytes; a question stands near the end of an answer
local MOST = 80 -- letters

-- The marks that end a sentence end none inside `code`, so they are other signs there for a while.
local ASIDE = { ["."] = "\1", ["!"] = "\2", ["?"] = "\3", ["*"] = "\4", ["_"] = "\5", ["["] = "\6" }
local BACK = { ["\1"] = ".", ["\2"] = "!", ["\3"] = "?", ["\4"] = "*", ["\5"] = "_", ["\6"] = "[" }

local function plain(line: string): string
	line = string.gsub(line, "`+([^`]*)`+", function(code)
		return (string.gsub(code, "[%.!%?%*_%[]", ASIDE))
	end)
	line = string.gsub(line, "^[%s>]*[%-%*%+]%s+", "")
	line = string.gsub(line, "^[%s>]*%d+[%.%)]%s+", "")
	line = string.gsub(line, "^[%s>]+", "")
	line = string.gsub(line, "!?%[([^%]]*)%]%([^%)]*%)", "%1")
	line = string.gsub(line, "%*+(%S[^%*]*)%*+", "%1")
	line = string.gsub(line, "%f[%w_]_+([^_]+)_+%f[^%w_]", "%1")
	line = string.gsub(line, "？", "?")
	return (string.gsub(line, "%s+", " "))
end

-- The last sentence of a line that ends in a question; `(y/N)` may stand behind it.
local function asked(line: string): string?
	local last = string.match(line, "^.*()%?[\"'%)%]]*%s*$") or string.match(line, "^.*()%?%s*[%(%[][^%(%)%[%]]*[%)%]]%s*$")
	if not last then
		return nil
	end
	local from = 1
	-- After `e.g.` a sentence goes on with a small letter.
	for upto in string.gmatch(string.sub(line, 1, last - 1), "[%.!%?][\"'%)%]]*%s+()") do
		if not string.match(line, "^%l", upto) then
			from = upto
		end
	end
	local text = string.gsub(string.match(string.sub(line, from), "^(.-)%s*$") :: string, "[\1-\6]", BACK)
	return if string.match(text, "[%w\x80-\xFF]") then text else nil
end

local function short(text: string): string?
	local count = utf8.len(text)
	if not count or count <= MOST then
		return if count then text else nil
	end
	local cut = string.sub(text, 1, utf8.offset(text, MOST) :: number - 1)
	local words = string.match(cut, "^(.*%S)%s") -- a word cut in two reads badly, one long word has no other end
	return (if words and #words > #cut // 2 then words else cut) .. "…"
end

--- The question an answer ends with, before the list of choices if there is one. Nil when none is found.
return function(answer: string): string?
	local lines, fenced = {}, false
	for line in string.gmatch(string.gsub(string.sub(answer, -TAIL), "^[\x80-\xBF]+", ""), "[^\r\n]+") do
		if string.match(line, "^%s*```") or string.match(line, "^%s*~~~") then
			fenced = not fenced
		elseif not fenced and string.match(line, "%S") and not (string.match(line, "^%s*#+%s") or string.match(line, "^%s*|")) then
			if string.match(line, "^%l") and #lines > 0 then
				lines[#lines] ..= " " .. line -- the sentence before goes on
			else
				table.insert(lines, line)
			end
		end
	end
	for k = #lines, 1, -1 do
		local found = asked(plain(lines[k]))
		if found then
			return short(found)
		end
	end
	return nil
end
