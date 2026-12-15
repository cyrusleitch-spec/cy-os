"""Rebuild public/index.html from the CY.OS page (cyos.html). Usage: python3 build.py path/to/cyos.html"""
import sys
s=open(sys.argv[1] if len(sys.argv)>1 else 'cyos-source.html').read()
tag='<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.min.js"></script>\n<script src="/supabase-adapter.js"></script>\n'
i=s.index('<script>'); assert s.count('<script>')>=1
head='<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="noindex,nofollow"><style>*,*::before,*::after{box-sizing:border-box}body{margin:0}[hidden]{display:none!important}</style></head><body>'
open('public/index.html','w').write(head+s[:i]+tag+s[i:]+'</body></html>')
print('built public/index.html')
