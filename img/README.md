Project photos live here, one subfolder per project.

To add a photo: upload it into the project's subfolder (or make a new one), then add a line to that
project's "images" list in projects.json:

    { "src": "img/your-folder/your-photo.jpg", "alt": "what the photo shows" }

The editor at /editor.html does this for you — its Photos box takes one line per photo:

    img/your-folder/your-photo.jpg | what the photo shows

The first photo on the list is the one that shows on the card; the rest become clickable thumbnails.
Keep photos under ~1 MB each. Landscape (16:9-ish) crops best. The "alt" text is what screen readers
read aloud and what shows under the photo in the enlarged view, so write it as a plain description.

Small copies: the pages show img/small/<file name>-480.webp and -1200.webp instead of the full photo, so they load
fast on a phone. A photo without them still works, it just loads the full file. To make them, from the repo folder:

    for w in 480 1200; do ffmpeg -y -i img/your-folder/your-photo.jpg -vf "scale='min(iw,$w)':-2" -quality 75 img/small/your-photo-$w.webp; done

If you replace a photo and keep its name, make its small copies again (or delete them), or the old one keeps showing.

Settings a project can have in projects.json that the editor keeps but has no box for:

    "stat": true            show the first key fact on its home page card (only for a real result or design limit)
    "thumb": "img/..."      a different picture for the card than the first photo
    "focus": "50% 40%"      which part of the photo stays in view when it is cropped (across, then down)
    "cad": true             the email box on the project page mentions the CAD
    "linkLabel": "Open ..." the words on the button that goes to "link"
