# regions.py: skin sample points for the frame's shadow, as FaceMesh landmark pairs (left, right) plus a fractional offset
# toward a second landmark. Shared by measure_shadow.py and the point-overlay check.
REG = {
  'cheek2': [(101, 50, .5), (330, 280, .5)],       # a little lower on the cheek
  'nose': [(196, 174, .5), (419, 399, .5)],        # side of the nose at the pads
  'bridge': [(168, 6, .5), (168, 6, .5)],          # top of the nose under the bridge
  'lid': [(27, 28, .5), (257, 258, .5)],           # upper eyelid under the top bar (seen through the lens)
  'temple': [(34, 127, .5), (264, 356, .5)],       # temple, behind the hinge, under the arm
  'ref': [(205, 207, .5), (425, 427, .5)],         # lower cheek, far from the frame (reference)
}
def pts(p, name):
    return [((p[a][0] * (1 - f) + p[b][0] * f), (p[a][1] * (1 - f) + p[b][1] * f)) for a, b, f in REG[name]]
