"""Package the fresh reader build only when it matches the tested files."""
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED
import sys
import json


def package(staging, reference, destination):
    files = {}
    for path in sorted(staging.rglob("*")):
        if path.is_symlink():
            raise ValueError(f"Unexpected symlink {path}")
        if path.is_file():
            name = path.relative_to(staging).as_posix()
            data = path.read_bytes()
            if data != (reference / name).read_bytes():
                raise ValueError(f"Recheck changed build file {name}")
            files[name] = data
    artists = json.loads(files["artists.json"])["artists"]
    tracks = [track for artist in artists for track in artist["tracks"]]
    links = sum(bool(track.get("url")) for track in tracks)
    counts = (f"This snapshot contains {len(artists)} profiles and {len(tracks)} "
              f"recommendations. {links} tracks have external listening links.")
    guide = Path("preview/README.md").read_text(encoding="utf-8")
    files["START-HERE.txt"] = guide.replace("\n", "\n\n" + counts + "\n", 1).encode("utf-8")
    with TemporaryDirectory(dir=destination.parent) as folder:
        pending = Path(folder) / "preview.zip"
        with ZipFile(pending, "w") as archive:
            for name, data in files.items():
                # Fixed timestamps keep identical builds byte-stable.
                archive.writestr(ZipInfo(name), data, compress_type=ZIP_DEFLATED)
        with ZipFile(pending) as archive:
            if archive.namelist() != list(files) or any(
                archive.read(name) != data for name, data in files.items()
            ):
                raise ValueError("Archive verification failed")
        pending.replace(destination)


if __name__ == "__main__":
    package(*map(Path, sys.argv[1:]))
