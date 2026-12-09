"""Cross-check the published replay, cutaway meshes and guide map offline."""
from collections import Counter
import json
from pathlib import Path
import re
import unittest
import xml.etree.ElementTree as ET

ASSETS = Path(__file__).resolve().parents[1] / "assets"
DIRECTIONS = {"NORTH": (0, 0, -1), "SOUTH": (0, 0, 1),
              "WEST": (-1, 0, 0), "EAST": (1, 0, 0)}
MAP_RUN = re.compile(r"M(-?\d+) (-?\d+)h(\d+)v1h-\3z")


def floor_cells(step, mesh):
    """Transform local floor voxels around the prefab's native rotated minimum."""
    dx, dy, dz = step["pasteMin"]
    width, _, depth = mesh["size"]
    for role, normal, x0, y0, z0, x1, _, z1 in mesh["quads"]:
        if (role, normal) != (0, 2):  # Upper face of a walkable floor voxel
            continue
        for x in range(x0, x1):
            for z in range(z0, z1):
                rx, rz = {
                    "NONE": (x, z),
                    "CLOCKWISE_90": (depth - 1 - z, x),
                    "CLOCKWISE_180": (width - 1 - x, depth - 1 - z),
                    "COUNTERCLOCKWISE_90": (z, width - 1 - x),
                }[step["rotation"]]
                yield dx + rx, dy + y0 - 1, dz + rz


class ReplayTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.replay = json.loads((ASSETS / "labyrinth-replay.json").read_text())
        cls.geometry = json.loads((ASSETS / "labyrinth-geometry.json").read_text())

    def test_socket_ledger(self):
        self.assertEqual((self.replay["pack"], self.replay["seed"], self.replay["cap"]),
                         ("labyrinth", 61, 196))
        steps = self.replay["steps"]
        self.assertEqual(len(steps), 200)
        self.assertEqual(sum(step["closing"] for step in steps), 4)
        origin = " ".join(str(v) for v in self.replay["origin"])
        command = f"csxgenerate labyrinth {origin} {self.replay['cap']} {self.replay['seed']} --world=csx_labyrinth"
        self.assertIn(command, (ASSETS.parent / "guida.html").read_text(encoding="utf-8"))
        seen, pending = set(), {}
        for index, step in enumerate(steps):
            with self.subTest(step=index):
                self.assertEqual(step["index"], index)
                self.assertEqual(step["closing"], index >= self.replay["cap"])
                if index == 0:
                    self.assertIsNone(step["consumed"])
                    self.assertEqual(step["parent"], -1)
                    self.assertEqual(step["entrance"], self.replay["origin"])
                else:
                    self.assertIn(step["consumed"], pending)
                    parent, socket = pending.pop(step["consumed"])
                    self.assertEqual(step["parent"], parent)
                    direction = DIRECTIONS[socket["facing"]]
                    entrance = [p + d for p, d in zip(socket["position"], direction)]
                    self.assertEqual(step["entrance"], entrance)
                if step["closing"]:
                    self.assertEqual(step["children"], [])
                for child in step["children"]:
                    self.assertNotIn(child["id"], seen)
                    seen.add(child["id"])
                    pending[child["id"]] = (index, child)
                self.assertEqual(step["open"], len(pending))
        self.assertFalse(pending)

    def test_four_cardinal_arms_grow_from_the_same_center(self):
        steps = self.replay["steps"]
        first = steps[0]
        center = first["entrance"]
        doors = {s["facing"]: s for s in first["children"]}
        self.assertEqual(first["open"], 4)
        self.assertEqual(set(doors), set(DIRECTIONS))
        children = {s["consumed"]: s for s in steps if s["parent"] == 0}
        self.assertEqual(set(children), {s["id"] for s in doors.values()})
        for face, direction in DIRECTIONS.items():
            with self.subTest(face=face):
                door = doors[face]
                self.assertEqual(door["position"], [p + 9 * d for p, d in zip(center, direction)])
                attached = children[door["id"]]
                self.assertFalse(attached["closing"])
                self.assertTrue(attached["children"])
        directions_by_socket = {door["id"]: face for face, door in doors.items()}
        arms = {}
        ordinary = Counter()
        for step in steps[1:]:
            parent = step["parent"]
            face = directions_by_socket[step["consumed"]] if parent == 0 else arms[parent]
            arms[step["index"]] = face
            if not step["closing"]:
                ordinary[face] += 1
        self.assertEqual(ordinary, {"EAST": 138, "NORTH": 25, "SOUTH": 7, "WEST": 25})
        svg = ET.parse(ASSETS / "labyrinth-seed61.svg")
        ring = svg.find(".//{*}g[@id='start']/{*}circle")
        self.assertIsNotNone(ring)
        self.assertEqual((float(ring.attrib["cx"]), float(ring.attrib["cy"])), (center[0] + .5, center[2] + .5))

    def test_interactive_landmarks_are_in_the_recorded_structure(self):
        steps = self.replay["steps"]
        consumed = {step["consumed"]: step for step in steps[1:]}
        main = {0}
        crosses = []
        straights = set()
        for step in steps[1:]:
            parent = steps[step["parent"]]
            source = next(s for s in parent["children"] if s["id"] == step["consumed"])
            exits = step["children"]
            if parent["index"] in main and source == parent["children"][0]:
                main.add(step["index"])
                if exits and exits[0]["facing"] == source["facing"] and not consumed[exits[0]["id"]]["closing"]:
                    straights.add(source["facing"])
            elif len(exits) == 3:
                # The input doorway points back toward the already-built parent.
                sides = {tuple(-n for n in DIRECTIONS[source["facing"]])}
                sides.update(DIRECTIONS[s["facing"]] for s in exits)
                if sides == set(DIRECTIONS.values()):
                    crosses.append(step["index"])
        self.assertTrue(crosses, "The lateral-junction shortcut needs an actual four-way crossing")
        self.assertIn("WEST", straights, "The tour needs a sustained westbound main route")

    def test_mesh_rectangles(self):
        self.assertEqual(self.geometry["version"], 1)
        used = {step["prefab"] for step in self.replay["steps"]}
        self.assertEqual(set(self.geometry["templates"]), used)
        self.assertEqual(len(used), 49)
        for name, mesh in self.geometry["templates"].items():
            with self.subTest(prefab=name):
                self.assertTrue(mesh["quads"])
                for role, normal, *corners in mesh["quads"]:
                    self.assertIn(role, (0, 1))  # Floor or wall
                    self.assertIn(abs(normal), (1, 2, 3))
                    self.assertEqual(len(corners), 6)
                    for axis, (lo, hi, size) in enumerate(zip(corners[:3], corners[3:], mesh["size"]), 1):
                        self.assertTrue(0 <= lo <= hi <= size)
                        self.assertEqual(lo == hi, axis == abs(normal))

    def test_transformed_floors_match_guide_map(self):
        tiles = set()
        for step in self.replay["steps"]:
            with self.subTest(step=step["index"], prefab=step["prefab"]):
                cells = set(floor_cells(step, self.geometry["templates"][step["prefab"]]))
                self.assertIn(tuple(step["entrance"]), cells)
                for socket in step["children"]:
                    self.assertIn(tuple(socket["position"]), cells)
                self.assertTrue(tiles.isdisjoint(cells), "Modules share walkable floor voxels")
                tiles.update(cells)

        guide = set()
        for level in ET.parse(ASSETS / "labyrinth-seed61.svg").findall(".//{*}g"):
            group_id = level.get("id", "")
            if group_id.startswith("floor-"):
                y = int(group_id.removeprefix("floor-"))
                for path in level.findall("{*}path"):
                    commands = path.attrib["d"]
                    self.assertEqual(MAP_RUN.sub("", commands), "", "Unexpected map path encoding")
                    for x, z, width in MAP_RUN.findall(commands):
                        guide.update((int(x) + i, y, int(z)) for i in range(int(width)))
        self.assertEqual(len(guide), 24520)
        self.assertEqual((min(y for _, y, _ in guide), max(y for _, y, _ in guide)), (93, 113))
        self.assertEqual(tiles, guide)


if __name__ == "__main__":
    unittest.main()
