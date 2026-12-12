import re

with open('src/components/store/HeroSlider.tsx', 'r', encoding='utf-8') as f:
    content = f.read()

# Fix the className on line 100 - replace escaped quotes with normal quotes
# The problematic pattern is: className=\\\"absolute inset-0...\\\\\" 
# We need to change it to: className="absolute inset-0...

# Find and replace the specific pattern
old_pattern = 'className=\\\\\\\"absolute inset-0 z-0 w-full h-full object-contain md:object-cover object-center\\\\\\\\\\\\\\\"'
new_pattern = 'className="absolute inset-0 z-0 w-full h-full object-contain md:object-cover object-center"'

# Simple replacement - just replace the className attribute fixing the quote escaping
content = content.replace(
    'className=\\\"absolute inset-0 z-0 w-full h-full object-contain md:object-cover object-center\\\\\"',
    'className="absolute inset-0 z-0 w-full h-full object-contain md:object-cover object-center"'
)

with open('src/components/store/HeroSlider.tsx', 'w', encoding='utf-8') as f:
    f.write(content)

print("Fixed HeroSlider.tsx")