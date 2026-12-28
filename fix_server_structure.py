#!/usr/bin/env python3
"""
Fix server.mjs structure by extracting nested payment handlers
"""

with open('server.mjs', 'r', encoding='utf-8') as f:
    lines = f.readlines()

# Find the line numbers
handle_events_start = None
handle_pay_deposit_start = None
handle_pay_withdraw_start = None
handle_pay_callback_start = None

for i, line in enumerate(lines):
    if 'async function handleEvents(' in line:
        handle_events_start = i
    elif '  async function handlePayDeposit(' in line:
        handle_pay_deposit_start = i
    elif '  async function handlePayWithdraw(' in line:
        handle_pay_withdraw_start = i
    elif '  async function handlePayCallback(' in line:
        handle_pay_callback_start = i

print(f"handleEvents starts at line {handle_events_start + 1}")
print(f"handlePayDeposit starts at line {handle_pay_deposit_start + 1}")
print(f"handlePayWithdraw starts at line {handle_pay_withdraw_start + 1}")
print(f"handlePayCallback starts at line {handle_pay_callback_start + 1}")

# Find where handleEvents actually starts its logic (after the nested function calls)
events_logic_start = None
for i in range(handle_events_start, handle_pay_deposit_start):
    if 'const requestedDay' in lines[i]:
        events_logic_start = i
        break

print(f"handleEvents logic starts at line {events_logic_start + 1}")

# Find where each payment handler ends
def find_function_end(start_line):
    """Find where a function ends by counting braces"""
    brace_count = 0
    in_function = False
    for i in range(start_line, len(lines)):
        for char in lines[i]:
            if char == '{':
                in_function = True
                brace_count += 1
            elif char == '}':
                brace_count -= 1
                if in_function and brace_count == 0:
                    return i
    return None

deposit_end = find_function_end(handle_pay_deposit_start)
withdraw_end = find_function_end(handle_pay_withdraw_start)
callback_end = find_function_end(handle_pay_callback_start)

print(f"handlePayDeposit ends at line {deposit_end + 1}")
print(f"handlePayWithdraw ends at line {withdraw_end + 1}")
print(f"handlePayCallback ends at line {callback_end + 1}")

# Now reconstruct the file
new_lines = []

# Part 1: Everything before handleEvents
new_lines.extend(lines[:handle_events_start])

# Part 2: Extract and add the three payment handlers (remove 2-space indent)
def unindent_function(start, end):
    """Remove 2-space indent from nested function"""
    result = []
    for i in range(start, end + 1):
        line = lines[i]
        if line.startswith('  ') and not line.startswith('   '):  # Has 2-space indent
            result.append(line[2:])  # Remove 2 spaces
        else:
            result.append(line)
    return result

# Add handlePayDeposit
new_lines.extend(unindent_function(handle_pay_deposit_start, deposit_end))
new_lines.append('\n')

# Add handlePayWithdraw  
new_lines.extend(unindent_function(handle_pay_withdraw_start, withdraw_end))
new_lines.append('\n')

# Add handlePayCallback
new_lines.extend(unindent_function(handle_pay_callback_start, callback_end))
new_lines.append('\n')

# Part 3: Add handleEvents WITHOUT the nested functions and WITHOUT the routing checks at the start
new_lines.append('async function handleEvents(requestUrl, response, request) {\n')
# Skip the routing checks (lines 1400-1410) and go straight to the logic
new_lines.extend(lines[events_logic_start:handle_pay_deposit_start])
# Skip all the nested payment handlers and continue after handlePayCallback ends
new_lines.extend(lines[callback_end + 1:])

# Write the fixed file
with open('server.mjs', 'w', encoding='utf-8') as f:
    f.writelines(new_lines)

print("\nFixed! Payment handlers extracted successfully.")
