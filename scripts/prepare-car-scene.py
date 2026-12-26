"""
Turns the "Garnet Box Racer" car into the "what you see" scene a driver sits in.

The source is `garnet-box-racer.glb` by vinish.dev (https://vinish.dev/free-3d-models/), CC BY 4.0.
What comes out is a changed version of it, under the same licence:
  python3 -I scripts/prepare-car-scene.py garnet-box-racer.glb public/scenes

The headset draws the scene with no lights, reflections or materials of its own, so all of that is
worked out here, by tracing rays from the driver's eye point:
  - only the triangles a driver can see are kept, leaning included, and the glass is left out;
  - large triangles are cut up and each corner gets the colour the light gives it there;
  - the mirrors get a painted picture of the road behind, as if set for this driver;
  - a straight of a race track is put around the car.

Three files are written:
  - `car.bin`: the triangles, laid out as `src/lib/modelFile.ts` reads them;
  - `car-details.webp`: the pictures on the mirrors and the dashboard screens;
  - `car.webp`: the same view in the radar's projection, as `reproject-scene.py` makes one from a photo.

Lengths are in metres. The source has the driver's left along its first axis, up along its second
and ahead along its third; the output has the driver's right, up and back, from the eye point.

Needs Python 3 with Pillow (WebP support) and NumPy. It takes a few minutes on all processor cores.
"""

import argparse
import io
import json
import math
import multiprocessing
import os
import struct

import numpy
from PIL import Image

# A hand's breadth ahead of the headrest, with room for the head under the roof.
EYE_IN_CAR = numpy.array([0.335, 0.97, -0.28])
CAR_TO_SCENE = numpy.array([-1.0, 1.0, -1.0])
GROUND = -EYE_IN_CAR[1]

# Lights, flames and turn signals the source keeps shrunk to nothing.
SKIPPED_NODES = ('Glow', 'Indicator', 'Flame')
# The door mirrors move this far. Where the source has them, the far one hides behind the windscreen pillar.
MOVED_NODES = {'Mirror_L': (0, 0.035, -0.07), 'Mirror_R': (0, 0.035, -0.07)}
ADDED_BOXES = (
    # A stem holding the inside mirror, which hangs in the air in the source, to the windscreen.
    ((-0.012, 1.11, 0.348), (0.012, 1.137, 0.36)),
    # A wall behind the dashboard, where the road would show through a gap under the windscreen.
    ((-0.75, 0.5, 0.75), (0.75, 0.8, 0.76)),
)
# Two opposite corners of the inside mirror's glass, which the source leaves as part of its case.
INSIDE_MIRROR = ((0.095, 1.069, 0.3395), (-0.095, 1.111, 0.3395))
# How far outward a door mirror shows the road, in degrees, and the radius in metres its glass, or the inside one's, bulges by.
DOOR_MIRROR_OUTWARD = 5
DOOR_MIRROR_BULGE = 1.4
INSIDE_MIRROR_BULGE = 4
GLASS = ('Glass', 'Glass_Clear', 'Lens_Red', 'Lens_Dark')
PICTURED = ('Mirror', 'Screens')

# Where the head may go: every combination of these shifts from the eye point.
HEAD_SHIFTS = ((-0.3, -0.15, 0.0, 0.15, 0.3), (-0.15, 0.06), (-0.3, -0.1, 0.1))
# A triangle's edges are cut until none covers more degrees than this, seen from the eye point.
LONGEST_EDGE_DEGREES = {'ahead': 3, 'behind': 6}

# The same colours as the car's `sky` and `ground` in `src/lib/scene.ts`.
SKY_TOP = (0x5B, 0x8F, 0xCB)
SKY_BOTTOM = (0xD9, 0xE6, 0xEF)
GROUND_COLOUR = (0x7F, 0x92, 0x6C)

SUN = numpy.array([-0.45, 0.75, -0.5]) / numpy.linalg.norm([-0.45, 0.75, -0.5])
RAYS_AROUND = 1_500_000
LIGHT_RAYS = 120
GLOSS_RAYS = 24
# What a ray meeting the car itself brings back, a rough stand-in for light bouncing around inside.
BOUNCED_LIGHT = numpy.array([0.150, 0.146, 0.140])
# How much of the light's own colour is taken away, as eyes used to it do.
LIGHT_GREYED = 0.6
EXPOSURE = 2.4
# Added to every colour's share of reflected light, so black trim keeps its shape.
SMALLEST_ALBEDO = 0.035

# A power of two, which the headset's smaller copies of the picture need.
DETAIL_SIZE = 1024
MIRROR_PICTURE = (384, 176)
# Pixels left empty between two pictures, so neither bleeds into the other.
PICTURE_GAP = 8
SCREEN_SIZE = 640
FLAT_SIZE = 2048
MODEL_MARK = b'FAM1'
QUANTISED = 32767
CHUNK = 30000


def to_linear(colour):
    share = numpy.asarray(colour, dtype=numpy.float64)
    return numpy.where(share <= 0.04045, share / 12.92, ((share + 0.055) / 1.055) ** 2.4)


def to_display(light):
    light = numpy.clip(light, 0, 1)
    return numpy.where(light <= 0.0031308, light * 12.92, 1.055 * light ** (1 / 2.4) - 0.055)


def tone_mapped(light):
    """Display colour of a light level: the brighter it is the less it gains, so metal doesn't burn out."""
    return to_display(1 - numpy.exp(-light * EXPOSURE))


def crossed(first, second):
    """`numpy.cross` for rows of three, several times faster."""
    return numpy.stack([
        first[:, 1] * second[:, 2] - first[:, 2] * second[:, 1],
        first[:, 2] * second[:, 0] - first[:, 0] * second[:, 2],
        first[:, 0] * second[:, 1] - first[:, 1] * second[:, 0],
    ], axis=1)


def unit(vectors):
    return vectors / numpy.maximum(numpy.linalg.norm(vectors, axis=-1, keepdims=True), 1e-12)


def scene_place(place):
    """Places in the source's own frame, moved to the scene's."""
    return (numpy.array(place) - EYE_IN_CAR) * CAR_TO_SCENE


# Reading the source model


class SourceModel:
    """The few parts of a binary glTF file this car uses."""

    TYPES = {5121: 'u1', 5123: '<u2', 5125: '<u4', 5126: '<f4'}
    WIDTHS = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}

    def __init__(self, path):
        with open(path, 'rb') as opened:
            content = opened.read()
        json_length = struct.unpack('<I', content[12:16])[0]
        self.tree = json.loads(content[20:20 + json_length])
        self.binary = content[28 + json_length:]

    def values(self, accessor_index):
        accessor = self.tree['accessors'][accessor_index]
        view = self.tree['bufferViews'][accessor['bufferView']]
        number = numpy.dtype(self.TYPES[accessor['componentType']])
        width = self.WIDTHS[accessor['type']]
        stride = view.get('byteStride', number.itemsize * width)
        offset = view.get('byteOffset', 0) + accessor.get('byteOffset', 0)
        return numpy.ndarray((accessor['count'], width), number, self.binary, offset, (stride, number.itemsize)).copy()

    def image(self, texture_index):
        source = self.tree['images'][self.tree['textures'][texture_index]['source']]
        view = self.tree['bufferViews'][source['bufferView']]
        start = view.get('byteOffset', 0)
        return Image.open(io.BytesIO(self.binary[start:start + view['byteLength']])).convert('RGB')

    def materials(self):
        """The materials' names, reflected colours, metal shares, roughness and whether both sides show, each as one array."""
        described = []
        for material in self.tree['materials']:
            surface = material.get('pbrMetallicRoughness', {})
            colour = numpy.array(surface.get('baseColorFactor', [1, 1, 1, 1])[:3])
            if 'baseColorTexture' in surface:
                pixels = numpy.asarray(self.image(surface['baseColorTexture']['index']), dtype=numpy.float64) / 255
                colour = colour * to_linear(pixels).mean(axis=(0, 1))
            described.append({
                'name': material['name'],
                'colour': colour,
                'metal': surface.get('metallicFactor', 1),
                'roughness': surface.get('roughnessFactor', 1),
                'two_sided': material.get('doubleSided', False),
            })
        return {key: numpy.array([material[key] for material in described]) for key in described[0]}

    def triangles(self):
        """Every triangle of the most detailed version: corners, normals, picture places and material."""
        collected = {'corners': [], 'normals': [], 'spots': [], 'material': []}
        nodes = self.tree['nodes']

        def visit(node_index, turn, place):
            node = nodes[node_index]
            if any(part in node.get('name', '') for part in SKIPPED_NODES):
                return
            shift = numpy.add(node.get('translation', [0, 0, 0]), MOVED_NODES.get(node.get('name'), [0, 0, 0]))
            place = place + turn @ shift
            turn = turn @ rotation_matrix(node.get('rotation', [0, 0, 0, 1]))
            for primitive in self.tree['meshes'][node['mesh']]['primitives'] if 'mesh' in node else []:
                order = self.values(primitive['indices']).reshape(-1, 3).astype(numpy.int64)
                attributes = primitive['attributes']
                collected['corners'].append((self.values(attributes['POSITION']) @ turn.T + place)[order])
                collected['normals'].append((self.values(attributes['NORMAL']) @ turn.T)[order])
                spots = self.values(attributes['TEXCOORD_0'])[order] if 'TEXCOORD_0' in attributes else numpy.zeros((*order.shape, 2))
                collected['spots'].append(spots)
                collected['material'].append(numpy.full(len(order), primitive['material']))
            for child in node.get('children', []):
                visit(child, turn, place)

        for root in self.tree['scenes'][0]['nodes']:
            visit(root, numpy.eye(3), numpy.zeros(3))
        joined = {key: numpy.concatenate(parts).astype(numpy.float64) for key, parts in collected.items()}
        joined['corners'] = scene_place(joined['corners'])
        joined['normals'] = unit(joined['normals'] * CAR_TO_SCENE)
        joined['material'] = joined['material'].astype(numpy.int64)
        return joined


def rotation_matrix(quaternion):
    along, up, ahead, scalar = quaternion
    return numpy.array([
        [1 - 2 * (up * up + ahead * ahead), 2 * (along * up - ahead * scalar), 2 * (along * ahead + up * scalar)],
        [2 * (along * up + ahead * scalar), 1 - 2 * (along * along + ahead * ahead), 2 * (up * ahead - along * scalar)],
        [2 * (along * ahead - up * scalar), 2 * (up * ahead + along * scalar), 1 - 2 * (along * along + up * up)],
    ])


def picked(triangles, chosen):
    return {key: values[chosen] for key, values in triangles.items()}


def joined_triangles(*groups):
    return {key: numpy.concatenate([group[key] for group in groups]) for key in groups[0]}


# Tracing rays


class Tracer:
    """Finds what rays meet among triangles, through a balanced tree of boxes."""

    LEAF = 4

    def __init__(self, corners):
        self.levels = max(0, math.ceil(math.log2(max(1, len(corners) / self.LEAF))))
        leaves = 2 ** self.levels
        padded = numpy.full(leaves * self.LEAF, -1)
        padded[:len(corners)] = numpy.arange(len(corners))
        centres = numpy.concatenate([corners.mean(axis=1), [[numpy.inf] * 3]])
        order = padded[None, :]
        for _ in range(self.levels):
            places = centres[order]
            finite = numpy.where(numpy.isfinite(places), places, numpy.nan)
            filled = numpy.isfinite(places[..., 0]).any(axis=1)
            spread = numpy.zeros((len(order), 3))
            spread[filled] = numpy.nanmax(finite[filled], axis=1) - numpy.nanmin(finite[filled], axis=1)
            axis = spread.argmax(axis=1)
            along = numpy.take_along_axis(places, axis[:, None, None], axis=2)[..., 0]
            order = numpy.take_along_axis(order, along.argsort(axis=1, kind='stable'), axis=1).reshape(len(order) * 2, -1)
        self.order = order.reshape(leaves, self.LEAF)
        safe = numpy.concatenate([corners, numpy.full((1, 3, 3), numpy.nan)])
        self.origin = safe[:, 0]
        self.first_side = safe[:, 1] - safe[:, 0]
        self.second_side = safe[:, 2] - safe[:, 0]
        members = safe[self.order].reshape(leaves, -1, 3)
        low = numpy.where(numpy.isnan(members), numpy.inf, members).min(axis=1) - 1e-6
        high = numpy.where(numpy.isnan(members), -numpy.inf, members).max(axis=1) + 1e-6
        lows, highs = [low], [high]
        while len(lows[0]) > 1:
            lows.insert(0, numpy.minimum(lows[0][0::2], lows[0][1::2]))
            highs.insert(0, numpy.maximum(highs[0][0::2], highs[0][1::2]))
        self.low, self.high = numpy.concatenate(lows), numpy.concatenate(highs)
        self.first_leaf = leaves - 1

    def entry(self, nodes, origins, inverses, best):
        """How far along each ray its box starts, infinite when the ray misses it or already met something nearer."""
        near = (self.low[nodes] - origins) * inverses
        far = (self.high[nodes] - origins) * inverses
        start = numpy.minimum(near, far).max(axis=1)
        end = numpy.maximum(near, far).min(axis=1)
        return numpy.where((end >= numpy.maximum(start, 0)) & (start < best), start, numpy.inf)

    def trace(self, origins, directions, reach=numpy.inf, any_hit=False):
        """The triangle each ray meets (-1 for none), and where on it."""
        count = len(origins)
        directions = numpy.where(numpy.abs(directions) < 1e-12, 1e-12, directions)
        inverses = 1 / directions
        best = numpy.broadcast_to(numpy.asarray(reach, dtype=numpy.float64), (count,)).copy()
        triangle = numpy.full(count, -1)
        places = numpy.zeros((count, 2))
        stack = numpy.zeros((count, self.levels + 2), dtype=numpy.int32)
        waiting = numpy.ones(count, dtype=numpy.int32)
        active = numpy.arange(count)
        while len(active):
            waiting[active] -= 1
            nodes = stack[active, waiting[active]]
            is_leaf = nodes >= self.first_leaf
            rays, leaves = active[is_leaf], nodes[is_leaf] - self.first_leaf
            if len(rays):
                self.meet(rays, leaves, origins, directions, best, triangle, places)
                if any_hit:
                    waiting[rays[triangle[rays] >= 0]] = 0
            rays, inner = active[~is_leaf], nodes[~is_leaf]
            if len(rays):
                left = 2 * inner + 1
                left_start = self.entry(left, origins[rays], inverses[rays], best[rays])
                right_start = self.entry(left + 1, origins[rays], inverses[rays], best[rays])
                left_first = left_start <= right_start
                for child, start in (
                    (numpy.where(left_first, left + 1, left), numpy.maximum(left_start, right_start)),
                    (numpy.where(left_first, left, left + 1), numpy.minimum(left_start, right_start)),
                ):
                    entered = numpy.isfinite(start)
                    pushed = rays[entered]
                    stack[pushed, waiting[pushed]] = child[entered]
                    waiting[pushed] += 1
            active = active[waiting[active] > 0]
        return triangle, places

    def meet(self, rays, leaves, origins, directions, best, triangle, places):
        """Updates the rays that meet one of their leaf's triangles nearer than anything before."""
        for slot in range(self.LEAF):
            members = self.order[leaves, slot]
            first, second = self.first_side[members], self.second_side[members]
            direction = directions[rays]
            across = crossed(direction, second)
            scale = numpy.einsum('ij,ij->i', first, across)
            with numpy.errstate(divide='ignore', invalid='ignore'):
                inverse = 1 / scale
                offset = origins[rays] - self.origin[members]
                along_first = numpy.einsum('ij,ij->i', offset, across) * inverse
                turned = crossed(offset, first)
                along_second = numpy.einsum('ij,ij->i', direction, turned) * inverse
                distance = numpy.einsum('ij,ij->i', second, turned) * inverse
                met = (
                    (along_first >= -1e-7) & (along_second >= -1e-7) & (along_first + along_second <= 1 + 1e-7)
                    & (distance > 1e-6) & (distance < best[rays])
                )
            hit = rays[met]
            best[hit] = distance[met]
            triangle[hit] = members[met]
            places[hit, 0], places[hit, 1] = along_first[met], along_second[met]


def in_parallel(work, count, chunk=CHUNK):
    """Runs `work(start, end)` over `count` items on every core; the workers share what this process has loaded."""
    global shared_work
    shared_work = work
    spans = [(start, min(count, start + chunk)) for start in range(0, count, chunk)]
    with multiprocessing.get_context('fork').Pool(max(1, (os.cpu_count() or 2) - 2)) as pool:
        return numpy.concatenate(pool.map(run_shared, spans, chunksize=1))


def run_shared(span):
    return shared_work(*span)


# What surrounds the car


def sky_colour(directions):
    """The sky's shades as the headset draws them, on the display."""
    height = numpy.degrees(numpy.arcsin(numpy.clip(directions[:, 1], -1, 1)))
    down = ((90 - height) / 90)[:, None]
    shade = numpy.array(SKY_TOP) + (numpy.array(SKY_BOTTOM) - numpy.array(SKY_TOP)) * down
    return numpy.where(down > 1, numpy.array(GROUND_COLOUR), shade) / 255


class Surroundings:
    """A straight of a race track. Later shapes paint over earlier ones, so each lies a little higher or nearer."""

    # Lengths of road ahead (negative is behind), closer together near the car. None is level with the eye.
    STATIONS = (-560, -300, -160, -90, -50, -28, -15, -8, -3.7, -1.1, 1.3, 4.1, 8, 15, 28, 50, 90, 160, 300, 560)
    HAZE_REACH = 420
    # The car stands right of the middle of a track 12 m wide.
    TRACK = (-7.5, 4.5)

    def __init__(self):
        self.corners = []
        self.colours = []

    def quad(self, corners, colour, lit=1.0):
        corners = numpy.array(corners, dtype=numpy.float64)
        away = numpy.linalg.norm(corners, axis=1, keepdims=True)
        haze = 1 - numpy.exp(-away / self.HAZE_REACH)
        shade = numpy.clip(numpy.array(colour) * lit, 0, 255)
        colours = (shade + (numpy.array(SKY_BOTTOM) - shade) * haze * 0.85) / 255
        self.corners += [corners[[0, 1, 2]], corners[[0, 2, 3]]]
        self.colours += [colours[[0, 1, 2]], colours[[0, 2, 3]]]

    def strip(self, left, right, height, colour):
        """A flat band along the whole track."""
        for start, end in zip(self.STATIONS, self.STATIONS[1:]):
            self.patch(left, right, start, end, height, colour)

    def patch(self, left, right, start, end, height, colour):
        level = GROUND + height
        self.quad([[left, level, -start], [right, level, -start], [right, level, -end], [left, level, -end]], colour)

    def wall(self, across, low, high, colour):
        for start, end in zip(self.STATIONS, self.STATIONS[1:]):
            self.quad(
                [[across, GROUND + low, -start], [across, GROUND + high, -start], [across, GROUND + high, -end], [across, GROUND + low, -end]],
                colour,
            )

    def panel(self, left, right, low, high, ahead, colour):
        self.quad([[left, GROUND + low, -ahead], [right, GROUND + low, -ahead], [right, GROUND + high, -ahead], [left, GROUND + high, -ahead]], colour)

    def ridge(self, away, base, swing, step, colour, seed):
        """A wavy line of hills or treetops all around."""
        random = numpy.random.default_rng(seed)
        phases = random.uniform(0, 2 * math.pi, 5)
        turns = numpy.arange(0, 360, step) + 0.37
        waves = numpy.array([3, 7, 13, 29, 53])
        shares = numpy.array([0.4, 0.25, 0.2, 0.1, 0.05])
        heights = base + swing * (numpy.sin(numpy.radians(turns)[:, None] * waves + phases) * shares).sum(axis=1)
        for index, turn in enumerate(turns):
            following = (index + 1) % len(turns)
            ends = [numpy.radians(turn), numpy.radians(turns[following])]
            (first_side, first_ahead), (second_side, second_ahead) = [(away * math.sin(end), away * math.cos(end)) for end in ends]
            self.quad([
                [first_side, GROUND, -first_ahead], [second_side, GROUND, -second_ahead],
                [second_side, GROUND + heights[following], -second_ahead], [first_side, GROUND + heights[index], -first_ahead],
            ], colour)

    def build(self):
        left, right = self.TRACK
        self.ridge(590, 34, 26, 4, (92, 120, 128), 3)
        self.ridge(470, 15, 9, 1.5, (52, 82, 50), 8)
        for low, high, colour in ((-460, -21, (98, 128, 70)), (18, 460, (98, 128, 70)), (-21, left, (112, 142, 78)), (right, 18, (112, 142, 78))):
            self.strip(low, high, 0, colour)
        for across in (-21, 18):
            self.wall(across, 0, 0.35, (96, 100, 104))
            self.wall(across, 0.35, 0.65, (190, 195, 200))
            self.wall(across, 0.65, 0.95, (170, 176, 182))
        self.strip(left, right, 0.004, (92, 94, 98))
        # The darker line the cars take.
        self.strip(-2.1, 1.4, 0.008, (80, 82, 86))
        for across in (left + 0.25, right - 0.4):
            self.strip(across, across + 0.15, 0.012, (236, 236, 232))
        for side in (left - 0.9, right):
            for index, start in enumerate(numpy.arange(-88.9, 88, 2)):
                self.patch(side, side + 0.9, start, start + 2, 0.012, (196, 44, 40) if index % 2 else (232, 232, 228))
        for ahead in (150, 100, 50):
            self.panel(-10.4, -9.0, 0.9, 1.9, ahead, (240, 240, 236))
            self.panel(-9.8, -9.6, 0, 0.9, ahead, (70, 72, 74))
        # Two bridges, so that ahead and behind both have something to look at.
        for ahead, colour in ((230, (36, 92, 168)), (-62, (206, 62, 48))):
            for across in (-11.5, 8):
                self.panel(across, across + 0.6, 0, 5.4, ahead, (120, 124, 130))
            self.panel(-11.5, 8.6, 5.4, 7.2, ahead, colour)
            self.panel(-11.5, 8.6, 5.75, 6.1, ahead, (240, 240, 236))
        # A car following, simple but plain to see in a mirror.
        for low, high, half, colour in ((0.12, 0.7, 0.95, (38, 84, 160)), (0.7, 1.15, 0.66, (24, 30, 40)), (1.15, 1.22, 0.62, (38, 84, 160))):
            self.panel(-2.6 - half, -2.6 + half, low, high, -17, colour)
        for across in (-3.4, -2.15):
            self.panel(across, across + 0.35, 0.45, 0.58, -16.9, (250, 250, 240))
        return {'corners': numpy.array(self.corners), 'colours': numpy.array(self.colours)}


class World:
    """The surroundings to trace rays through."""

    def __init__(self, surroundings):
        self.colours = surroundings['colours']
        self.tracer = Tracer(surroundings['corners'])

    def seen(self, origins, directions):
        """The display colour each ray meets."""
        triangle, places = self.tracer.trace(origins, directions)
        colours = sky_colour(directions)
        met = triangle >= 0
        colours[met] = mixed(self.colours[triangle[met]], places[met])
        return colours

    def light(self, origins, directions):
        """The light each ray brings back, brighter around the sun."""
        toward_sun = numpy.clip(directions @ SUN, 0, 1)[:, None]
        in_sky = directions[:, 1:2] > 0.03
        light = to_linear(self.seen(origins, directions))
        light += (light.mean(axis=1, keepdims=True) - light) * LIGHT_GREYED
        return light * numpy.where(in_sky, 1 + 5 * toward_sun ** 24 + toward_sun ** 3, 1)


def mixed(corner_values, places):
    """Values between a triangle's corners, at the place a ray met it."""
    first, second = places[:, 0, None], places[:, 1, None]
    return corner_values[:, 0] * (1 - first - second) + corner_values[:, 1] * first + corner_values[:, 2] * second


# Keeping what shows


def seen_triangles(tracer, corners):
    """
    Which triangles show from anywhere the head may be: a ray to one of a few points on each has to
    arrive, or one sent all around has to meet it, as happens to a sliver between two others.
    """
    shifts = numpy.array(numpy.meshgrid(*HEAD_SHIFTS)).reshape(3, -1).T
    shares = numpy.array([[1, 1, 1], [8, 1, 1], [1, 8, 1], [1, 1, 8]], dtype=numpy.float64)
    shares /= shares.sum(axis=1, keepdims=True)

    def look(start, end):
        found = numpy.zeros(end - start, dtype=bool)
        for shift in shifts:
            for share in shares:
                left = numpy.flatnonzero(~found)
                targets = (corners[start + left] * share[None, :, None]).sum(axis=1)
                toward = targets - shift
                away = numpy.linalg.norm(toward, axis=1)
                blocked = tracer.trace(numpy.broadcast_to(shift, toward.shape), toward / away[:, None], away - 2e-4, any_hit=True)[0] >= 0
                found[left[~blocked]] = True
        return found

    def look_around(start, end):
        random = numpy.random.default_rng(start)
        directions = unit(random.normal(size=(end - start, 3)))
        origins = shifts[random.integers(0, len(shifts), end - start)] * random.uniform(0, 1, (end - start, 1))
        return tracer.trace(origins, directions)[0]

    seen = in_parallel(look, len(corners), 1500)
    met = in_parallel(look_around, RAYS_AROUND)
    seen[met[met >= 0]] = True
    return seen


def with_neighbours(seen, corners):
    """Adds the triangles sharing an edge with one that shows: a sliver no ray happened to meet would leave a hole."""
    _, corner = numpy.unique(numpy.round(corners.reshape(-1, 3) * 1e4), axis=0, return_inverse=True)
    corner = corner.reshape(-1, 3)
    edges = numpy.sort(numpy.stack([corner, numpy.roll(corner, -1, axis=1)], axis=2), axis=2).reshape(-1, 2)
    _, edge = numpy.unique(edges, axis=0, return_inverse=True)
    edge = edge.reshape(-1, 3)
    shown = numpy.zeros(edge.max() + 1, dtype=bool)
    shown[edge[seen]] = True
    return shown[edge].any(axis=1)


def cut_up(triangles):
    """
    Halves edges until none looks longer than the limit. Whether an edge is cut depends on its two
    ends alone, so triangles sharing one cut it alike and no gap opens between them.
    """
    limits = numpy.radians([LONGEST_EDGE_DEGREES['ahead'], LONGEST_EDGE_DEGREES['behind']])
    while True:
        corners = triangles['corners']
        following = numpy.roll(corners, -1, axis=1)
        middle = (corners + following) / 2
        away = numpy.maximum(numpy.linalg.norm(middle, axis=2), 0.25)
        long = numpy.linalg.norm(following - corners, axis=2) / away > limits[(middle[..., 2] > 0).astype(int)]
        count = long.sum(axis=1)
        if not count.any():
            return triangles
        # Turns each triangle so that its cut edges come first, the one after the first corner always among them.
        turn = numpy.where(count == 1, long.argmax(axis=1), numpy.where(count == 2, (long.argmin(axis=1) + 1) % 3, 0))
        order = (numpy.arange(3)[None, :] + turn[:, None]) % 3
        parts = [picked(triangles, count == 0)]
        for cuts, pieces in PIECES.items():
            chosen = count == cuts
            points = {}
            for key in ('corners', 'normals', 'spots'):
                values = numpy.take_along_axis(triangles[key][chosen], order[chosen][..., None], axis=1)
                points[key] = numpy.concatenate([values, (values + numpy.roll(values, -1, axis=1)) / 2], axis=1)
            for piece in pieces:
                parts.append({**{key: values[:, piece] for key, values in points.items()}, 'material': triangles['material'][chosen]})
        triangles = joined_triangles(*parts)


# Triangles made of a cut one, by how many edges are cut. Corners are 0 to 2, and 3 to 5 the middles of the edges after them.
PIECES = {
    1: ([0, 3, 2], [3, 1, 2]),
    2: ([3, 1, 4], [0, 3, 4], [0, 4, 2]),
    3: ([0, 3, 5], [3, 1, 4], [5, 4, 2], [3, 4, 5]),
}


# Colouring what is kept


def facing_eye(triangles, materials):
    """Turns the normals of sheets seen from behind, whose one description covers both sides."""
    corners = triangles['corners']
    flat = numpy.cross(corners[:, 1] - corners[:, 0], corners[:, 2] - corners[:, 0])
    # The source's corners run the other way around wherever they disagree with its normals.
    flat *= numpy.sign((flat * triangles['normals'].sum(axis=1)).sum(axis=1, keepdims=True))
    behind = (flat * corners.mean(axis=1)).sum(axis=1) > 0
    turned = behind & materials['two_sided'][triangles['material']]
    normals = unit(triangles['normals'])
    normals[turned] *= -1
    return {**triangles, 'normals': normals}


def shared_corners(triangles):
    """The distinct corners: place, normal, material, and a point just inside their triangles to look out from."""
    corners = triangles['corners'].reshape(-1, 3)
    normals = triangles['normals'].reshape(-1, 3)
    material = numpy.repeat(triangles['material'], 3)
    key = numpy.concatenate([numpy.round(corners * 2e4), numpy.round(normals * 20), material[:, None]], axis=1)
    _, first, order = numpy.unique(key, axis=0, return_index=True, return_inverse=True)
    order = order.ravel()
    centres = numpy.repeat(triangles['corners'].mean(axis=1), 3, axis=0)
    inside = numpy.zeros((len(first), 3))
    numpy.add.at(inside, order, centres)
    inside /= numpy.bincount(order)[:, None]
    return {
        'place': corners[first],
        'normal': normals[first],
        'material': material[first],
        'inside': corners[first] * 0.9 + inside * 0.1,
    }, order.reshape(-1, 3)


def hemisphere(count):
    """Directions around straight up, evenly spread so that each stands for the same share of the light on a matt surface."""
    index = numpy.arange(count) + 0.5
    across = numpy.sqrt(index / count)
    turn = index * math.pi * (3 - math.sqrt(5))
    return numpy.stack([across * numpy.cos(turn), across * numpy.sin(turn), numpy.sqrt(1 - across ** 2)], axis=1)


def light_from(tracer, world, origins, directions):
    """The light arriving at each origin from each direction, past the car. Sheets lying almost on one another don't shade each other."""
    blocked = tracer.trace(origins + directions * 8e-3, directions, any_hit=True)[0] >= 0
    light = numpy.broadcast_to(BOUNCED_LIGHT, origins.shape).copy()
    light[~blocked] = world.light(origins[~blocked], directions[~blocked])
    return light


def corner_colours(points, materials, tracer, world):
    """The display colour of each corner as seen from the eye point."""
    reflected = materials['colour'][points['material']]
    metal = materials['metal'][points['material']][:, None]
    roughness = materials['roughness'][points['material']][:, None]
    spread = hemisphere(LIGHT_RAYS)
    gloss = hemisphere(GLOSS_RAYS)

    def colour(start, end):
        normal = points['normal'][start:end]
        origin = points['inside'][start:end] + normal * 2e-3
        helper = numpy.where(numpy.abs(normal[:, 1:2]) < 0.9, [[0.0, 1.0, 0.0]], [[1.0, 0.0, 0.0]])
        side = unit(numpy.cross(helper, normal))
        other = numpy.cross(normal, side)
        matt = numpy.zeros_like(normal)
        for along_side, along_other, along_normal in spread:
            matt += light_from(tracer, world, origin, side * along_side + other * along_other + normal * along_normal)
        matt /= len(spread)

        toward_eye = unit(-points['place'][start:end])
        facing = numpy.clip((toward_eye * normal).sum(axis=1, keepdims=True), 0.12, 1)
        mirrored = unit(2 * facing * normal - toward_eye)
        blur = roughness[start:end] ** 2
        shine = numpy.zeros_like(normal)
        for along_side, along_other, _ in gloss:
            shine += light_from(tracer, world, origin, unit(mirrored + blur * (side * along_side + other * along_other)))
        shine /= len(gloss)

        own = reflected[start:end]
        straight = 0.04 + (own - 0.04) * metal[start:end]
        # Held back, or every edge seen from the side would shine as a thin line that flickers.
        glancing = numpy.maximum(0.6 * (1 - roughness[start:end]), straight)
        share = straight + (glancing - straight) * (1 - facing) ** 5
        return tone_mapped((own + SMALLEST_ALBEDO) * (1 - metal[start:end]) * matt + share * shine)

    return in_parallel(colour, len(points['normal']), 2500)


# The pictures on mirrors and screens


class Details:
    """One picture holding every mirror's and the dashboard screens', and the triangles showing it."""

    def __init__(self):
        self.picture = Image.new('RGB', (DETAIL_SIZE, DETAIL_SIZE), (20, 20, 22))
        self.corners = []
        self.spots = []

    def add(self, corners, spots, image, left, top):
        """Pastes `image` and maps `spots`, given as shares of it, to where it went. Its rim is repeated around it, for the blending between pixels."""
        rim = 2
        padded = numpy.pad(numpy.asarray(image), ((rim, rim), (rim, rim), (0, 0)), mode='edge')
        self.picture.paste(Image.fromarray(padded), (left, top))
        size = numpy.array(image.size)
        self.corners.append(corners)
        self.spots.append((numpy.array([left, top]) + rim + numpy.clip(spots, 0, 1) * size) / DETAIL_SIZE)


def mirror_picture(corners, outward, past, world, tracer, body_colours):
    """
    What a mirror shows the driver, painted for the eye point: glass bulging as if part of a ball,
    turned so that its middle shows the road behind, `outward` degrees away from the car.
    """
    low, high = corners.reshape(-1, 3).min(axis=0), corners.reshape(-1, 3).max(axis=0)
    width, height = MIRROR_PICTURE
    sampled = 2
    rights, ups = numpy.meshgrid(
        low[0] + (numpy.arange(width * sampled) + 0.5) / (width * sampled) * (high[0] - low[0]),
        high[1] - (numpy.arange(height * sampled) + 0.5) / (height * sampled) * (high[1] - low[1]),
    )
    points = numpy.stack([rights, ups, numpy.full_like(rights, high[2])], axis=2).reshape(-1, 3)
    middle = (low + high) / 2
    turn = math.radians(outward)
    behind = unit(numpy.array([math.sin(turn), -0.035, math.cos(turn)]))
    normal = unit(behind - unit(middle))
    normals = unit(normal + (points - middle) * [1, 1, 0] / past)
    arriving = unit(points)
    leaving = arriving - 2 * (arriving * normals).sum(axis=1, keepdims=True) * normals
    colours = world.seen(points, leaving)
    if tracer is not None:
        triangle = tracer.trace(points + [0, 0, 2e-3], leaving)[0]
        colours[triangle >= 0] = body_colours[triangle[triangle >= 0]]
    image = Image.fromarray(numpy.uint8(numpy.clip(colours * 0.92, 0, 1).reshape(height * sampled, width * sampled, 3) * 255 + 0.5))
    spots = (corners[..., :2] - [low[0], high[1]]) / [high[0] - low[0], low[1] - high[1]]
    return image.resize(MIRROR_PICTURE, Image.Resampling.LANCZOS), spots


def add_mirrors(details, triangles, tracer, world, materials):
    """Paints the three mirrors under the screens. The inside one looks past the car, whose back wall would fill it."""
    glass = triangles['corners'][materials['name'][triangles['material']] == 'Mirror']
    body_colours = rough_colours(triangles, materials)
    on_left = glass[:, :, 0].mean(axis=1) < 0
    low, high = (scene_place(corner) for corner in INSIDE_MIRROR)
    inside_glass = numpy.array([
        [low, [high[0], low[1], low[2]], high],
        [low, high, [low[0], high[1], low[2]]],
    ])
    width, height = MIRROR_PICTURE
    top = SCREEN_SIZE + PICTURE_GAP
    for name, corners, outward, bulge, blocking, left, row_top in (
        ('Left mirror', glass[on_left], -DOOR_MIRROR_OUTWARD, DOOR_MIRROR_BULGE, tracer, 0, top),
        ('Right mirror', glass[~on_left], DOOR_MIRROR_OUTWARD, DOOR_MIRROR_BULGE, tracer, width + PICTURE_GAP, top),
        ('Mirror inside', inside_glass, 0, INSIDE_MIRROR_BULGE, None, 0, top + height + PICTURE_GAP),
    ):
        report_angle(name, corners)
        image, spots = mirror_picture(corners, outward, bulge, world, blocking, body_colours)
        details.add(corners, spots, image, left, row_top)


def rough_colours(triangles, materials):
    """A plain colour per triangle for the car's own side in the door mirrors."""
    lit = 0.55 + 0.45 * numpy.abs(unit(triangles['normals'].sum(axis=1))[:, 1:2])
    reflected = materials['colour'][triangles['material']]
    return tone_mapped((reflected * 1.5 + 0.02) * lit * 0.5)


def box(low, high):
    """The twelve triangles of a box, with their normals."""
    corners, normals = [], []
    for axis in range(3):
        for value, sign in ((low[axis], -1), (high[axis], 1)):
            first, second = [other for other in range(3) if other != axis]
            face = numpy.zeros((4, 3))
            face[:, axis] = value
            face[:, first] = [low[first], high[first], high[first], low[first]]
            face[:, second] = [low[second], low[second], high[second], high[second]]
            normal = numpy.zeros((3, 3))
            normal[:, axis] = sign
            corners += [face[[0, 1, 2]], face[[0, 2, 3]]]
            normals += [normal, normal]
    return numpy.array(corners), numpy.array(normals)


def added_box(low, high, material):
    """A box as triangles of the model, from two opposite corners given in the source's own frame."""
    ends = numpy.array([scene_place(low), scene_place(high)])
    corners, normals = box(ends.min(axis=0), ends.max(axis=0))
    return {'corners': corners, 'normals': normals, 'spots': numpy.zeros((len(corners), 3, 2)), 'material': numpy.full(len(corners), material)}


def crossbars(corners, in_cage):
    """The roll cage's two slanted bars behind the seats, which run through the headrests in the source."""
    size = corners.max(axis=1) - corners.min(axis=1)
    middle = corners.mean(axis=1) * CAR_TO_SCENE + EYE_IN_CAR
    long_sides = (size[:, 0] > 0.4) & (size[:, 1] > 0.4)
    ends = (numpy.abs(middle[:, 0]) < 0.5) & (middle[:, 1] < 0.95)
    return in_cage & (long_sides | ends)


# Writing the results


def quantised(corners):
    """Every corner as whole numbers, and the length the largest number stands for."""
    reach = float(numpy.abs(corners).max()) * 1.0001
    return numpy.round(corners.reshape(-1, 3) / reach * QUANTISED).astype(numpy.int64), reach


def coloured_part(corners, colours):
    """Triangles sharing their corners, in the order given, which the surroundings are painted in."""
    places, reach = quantised(corners)
    shades = numpy.round(numpy.clip(colours.reshape(-1, 3), 0, 1) * 255).astype(numpy.int64)
    distinct, order = numpy.unique(numpy.concatenate([places, shades], axis=1), axis=0, return_inverse=True)
    order = order.reshape(-1, 3)
    order = order[(order[:, 0] != order[:, 1]) & (order[:, 1] != order[:, 2]) & (order[:, 0] != order[:, 2])]
    if len(distinct) > 65536:
        raise SystemExit(f'{len(distinct)} corners, more than 65536: raise LONGEST_EDGE_DEGREES')
    head = struct.pack('<IIf', len(distinct), len(order), reach)
    return head + distinct[:, :3].astype('<i2').tobytes() + distinct[:, 3:].astype('u1').tobytes() + order.astype('<u2').tobytes()


def pictured_part(corners, spots):
    places, reach = quantised(corners)
    head = struct.pack('<If', len(places) // 3, reach)
    return head + places.astype('<i2').tobytes() + numpy.round(spots.reshape(-1, 2) * 65535).astype('<u2').tobytes()


def flat_picture(body, body_colours, details, world):
    """The view from the eye point in the radar's projection: the distance from the centre is the angle from straight ahead."""
    detail_corners, detail_spots = numpy.concatenate(details.corners), numpy.concatenate(details.spots)
    tracer = Tracer(numpy.concatenate([body, detail_corners]))
    pixels = numpy.asarray(details.picture, dtype=numpy.float64) / 255
    sampled = FLAT_SIZE * 2

    def rows(start, end):
        across, down = numpy.meshgrid(numpy.arange(sampled), numpy.arange(start, end))
        rightward = (across.ravel() + 0.5) / FLAT_SIZE - 1
        upward = 1 - (down.ravel() + 0.5) / FLAT_SIZE
        from_centre = numpy.hypot(rightward, upward)
        angle = numpy.minimum(from_centre, 1) * math.pi
        around = numpy.arctan2(upward, rightward)
        directions = numpy.stack([numpy.sin(angle) * numpy.cos(around), numpy.sin(angle) * numpy.sin(around), -numpy.cos(angle)], axis=1)
        colours = numpy.full((len(angle), 3), 0.5)
        inside = numpy.flatnonzero(from_centre <= 1)
        triangle, places = tracer.trace(numpy.zeros((len(inside), 3)), directions[inside])
        clear = triangle < 0
        colours[inside[clear]] = world.seen(numpy.zeros((clear.sum(), 3)), directions[inside[clear]])
        on_body = (triangle >= 0) & (triangle < len(body))
        colours[inside[on_body]] = mixed(body_colours[triangle[on_body]], places[on_body])
        on_detail = triangle >= len(body)
        spots = mixed(detail_spots[triangle[on_detail] - len(body)], places[on_detail])
        column, row = numpy.clip((spots * DETAIL_SIZE).astype(numpy.int64), 0, DETAIL_SIZE - 1).T
        colours[inside[on_detail]] = pixels[row, column]
        # Averages each two by two block, to a finished row of pixels.
        square = colours.reshape((end - start) // 2, 2, FLAT_SIZE, 2, 3).mean(axis=(1, 3))
        return numpy.uint8(square * 255 + 0.5)

    return Image.fromarray(in_parallel(rows, sampled, 16))


def report_angle(name, corners):
    middle = unit((corners.reshape(-1, 3).min(axis=0) + corners.reshape(-1, 3).max(axis=0)) / 2)
    ahead = math.degrees(math.acos(-middle[2]))
    aside, above = math.degrees(math.atan2(middle[0], -middle[2])), math.degrees(math.asin(middle[1]))
    edges = numpy.degrees(numpy.arccos(-unit(corners.reshape(-1, 3))[:, 2]))
    print(f'{name}: {ahead:.1f} degrees from straight ahead ({aside:+.1f} to the right, {above:+.1f} up), from {edges.min():.1f} to {edges.max():.1f}')


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('source', help='garnet-box-racer.glb')
    parser.add_argument('target', help='folder to write the three files to')
    parser.add_argument('--no-flat', action='store_true', help='skip car.webp, the slowest of the three')
    arguments = parser.parse_args()

    model = SourceModel(arguments.source)
    materials = model.materials()
    names = materials['name']
    triangles = model.triangles()
    triangles = picked(triangles, ~numpy.isin(names[triangles['material']], GLASS))
    triangles = picked(triangles, ~crossbars(triangles['corners'], names[triangles['material']] == 'Cage'))
    dark = numpy.flatnonzero(names == 'Mirror_Case')[0]
    triangles = joined_triangles(triangles, *(added_box(low, high, dark) for low, high in ADDED_BOXES))
    everything = Tracer(triangles['corners'])
    seen = with_neighbours(seen_triangles(everything, triangles['corners']), triangles['corners'])
    print(f'{seen.sum()} of {len(seen)} triangles show')
    pictured = numpy.isin(names[triangles['material']], PICTURED)

    surroundings = Surroundings().build()
    world = World(surroundings)
    kept = cut_up(facing_eye(picked(triangles, seen & ~pictured), materials))
    points, order = shared_corners(kept)
    print(f'{len(kept["corners"])} triangles once cut up, {len(points["place"])} corners to colour')
    colours = corner_colours(points, materials, everything, world)[order]

    details = Details()
    screens = picked(triangles, names[triangles['material']] == 'Screens')
    screen_index = numpy.flatnonzero(names == 'Screens')[0]
    screen_picture = model.image(model.tree['materials'][screen_index]['pbrMetallicRoughness']['baseColorTexture']['index'])
    details.add(screens['corners'], screens['spots'], screen_picture.resize((SCREEN_SIZE, SCREEN_SIZE), Image.Resampling.LANCZOS), 0, 0)
    add_mirrors(details, triangles, everything, world, materials)

    parts = [
        coloured_part(surroundings['corners'], surroundings['colours']),
        coloured_part(kept['corners'], colours),
        pictured_part(numpy.concatenate(details.corners), numpy.concatenate(details.spots)),
    ]
    with open(os.path.join(arguments.target, 'car.bin'), 'wb') as opened:
        opened.write(MODEL_MARK + b''.join(parts))
    details.picture.save(os.path.join(arguments.target, 'car-details.webp'), quality=82, method=6)
    if not arguments.no_flat:
        flat = flat_picture(kept['corners'], colours, details, world)
        flat.save(os.path.join(arguments.target, 'car.webp'), quality=66, method=6)


if __name__ == '__main__':
    main()
