"""Synthetic floating-panel geometry examples. No rendered UI verified."""
from copy import deepcopy

def intersection(a, b):
    return max(0, min(a['x']+a['w'], b['x']+b['w'])-max(a['x'], b['x'])) * max(0, min(a['y']+a['h'], b['y']+b['h'])-max(a['y'], b['y']))

def recover(panel, workspace, handle=44):
    # Preserve size but keep a recoverable header/handle inside the workspace.
    p = dict(panel)
    p['x'] = min(max(p['x'], handle-p['w']), workspace['w']-handle)
    p['y'] = min(max(p['y'], 0), workspace['h']-min(handle, workspace['h']))
    return p

workspace={'w':1440,'h':900}; target={'w':1920,'h':1080}; original=deepcopy(target)
split=min((1440-280-360)/1920,900/1080); floating=min(1440/1920,900/1080)
assert round(split,6)==round(5/12,6) and floating==.75
panel={'x':1080,'y':0,'w':360,'h':900}; selection={'x':1200,'y':200,'w':100,'h':40}
assert intersection(panel,selection)==4000  # floating alone does NOT solve occlusion
moved=dict(panel,x=0);assert intersection(moved,selection)==0
collapsed=dict(panel,h=44);assert intersection(collapsed,selection)==0
outside={'x':3000,'y':2000,'w':360,'h':500}; restored=recover(outside,workspace)
assert restored['x']==1396 and restored['y']==856
assert target==original  # all operations above change Studio display only
print('PASS: 6 synthetic layout assertions: fit, occlusion, move, collapse, recovery, target invariance.')
print('44px handle is a test parameter, not a finalized visual token. Keyboard, browser hit-testing and usability unverified.')
