<script setup lang="ts">
import { onMounted, useTemplateRef, watch } from 'vue'
import FaceFitDrawing from '../components/FaceFitDrawing.vue'
import { useMessages } from '../i18n/useMessages.ts'
import { routeHref, type MethodSection } from '../lib/hashRoute.ts'
import { eyeDepths } from '../lib/submission.ts'

const props = withDefaults(defineProps<{ readonly section?: MethodSection | null }>(), { section: null })
/** The face-fit answers' words, shared with the form and the filters. */
const labels = useMessages().measureLabels
const sections = { credits: useTemplateRef<HTMLElement>('credits'), highest: useTemplateRef<HTMLElement>('highest') }

// The fragment holds the route, so a link to a section is scrolled to here.
function scrollToSection(): void {
    if (props.section !== null) sections[props.section].value?.scrollIntoView()
}
onMounted(scrollToSection)
watch(() => props.section, scrollToSection, { flush: 'post' })
</script>

<template>
    <article class="prose">
        <h1>How it works</h1>

        <h2>Why this site exists</h2>
        <p>
            About to buy a VR headset? It's hard to know how much field of view you'll actually get.
        </p>
        <ul>
            <li>
                <b>The headset sets the ceiling.</b> What a headset draws for each eye, its rendered field of view as
                <a
                    href="https://github.com/risa2000/hmdq"
                    target="_blank"
                    rel="noopener noreferrer"
                >hmdq</a> reads it,
                is the most anyone can see with it. How much of it actually reaches your eyes depends on
                your face. Driver tuning also changes how much gets drawn in the first place.
            </li>
            <li>
                <b>The tools disagree.</b> VR Headset Picker and TestHMD take their angles the same way as hmdq, but each
                measures differently, and WIMFOV uses its own standard. The same person in the same headset gets a different
                number from each tool.
            </li>
            <li>
                <b>Every face differs.</b> Deep-set eyes, a flat face, a high nose and the facial interface that comes with the
                headset all change how far your eyes sit from the lenses, and so how much you see. One person's result can be
                far out of reach for someone else.
            </li>
        </ul>
        <p>
            So here, people add their own measures, each with the tool it was taken with and a few simple details about the
            face and setup. You filter them and compare what people whose headset probably fits them the way it fits you
            have measured, one tool at a time: the mean, how much it varies, and the highest anyone has measured.
        </p>

        <h2>What is measured</h2>
        <p>
            Field of view is how much of the image you actually see, in degrees. Headset makers advertise one number, but
            what you really get depends on how the headset sits on your face. That's what this site collects.
        </p>
        <p>
            A measure gives an angle for each direction: left, right, up, down, and for some tools the diagonals in between.
            Joined together, these angles draw the shape of what you see. On the radar, a headset's highest is its best
            measure among those matching your filters, and its mean is the average angle in each direction.
        </p>
        <p ref="highest">
            FOV Atlas and WIMFOV measure many directions for each eye, so their highest is the measure in which both eyes see
            the largest area, given as a share of a half sphere. A wider but shorter view can show less overall, so the
            widest measure isn't always the one that sees the most. VR Headset Picker and TestHMD measure too few directions
            to draw that whole shape, so their highest is simply the widest.
        </p>

        <h2>One tool at a time</h2>
        <p>
            Each measuring tool gives its own numbers, a bit like shoe sizes from different brands. So you always pick one
            tool, and everything you see comes from that tool only. Numbers from different tools are never shown together,
            never converted into one another and never averaged.
        </p>
        <p>One reason they differ is how each tool decides you've reached the edge:</p>
        <ul>
            <li>
                <b>FOV Atlas</b> keeps asking whether you can still see a short line, one direction at a time, and keeps the
                last spot you said yes to. So it finds how far you see in that exact direction, which is what draws the shape
                on the radar.
            </li>
            <li>
                <b><a
                    href="https://vrheadsetpicker.com/"
                    target="_blank"
                    rel="noopener noreferrer"
                >VR Headset Picker</a></b>
                asks the same question, but with a long line across the whole side of the view. Seeing any part of it counts,
                so it finds how far you see anywhere along that side. That often lands right on the edge of what the headset
                draws, a few degrees further than FOV Atlas gets straight up, down or to the side on the same headset.
            </li>
            <li>
                <b><a
                    href="https://boll.itch.io/wimfov"
                    target="_blank"
                    rel="noopener noreferrer"
                >WIMFOV</a></b> lets you push
                the marker out yourself, as far as you like: where you stop is up to you. It measures sixteen directions per
                eye, which gives the most detailed shape.
            </li>
            <li>
                <b><a
                    href="https://knob2001.itch.io/testhmd"
                    target="_blank"
                    rel="noopener noreferrer"
                >TestHMD</a></b> moves a
                dot out to both sides at once until you can't see it. It's a rough measure: both eyes together, horizontal and
                vertical only. Its tiny dot can vanish on some headsets while a line would still show.
            </li>
        </ul>

        <h2>Staring ahead or looking around</h2>
        <p>
            Keeping your eyes on the centre usually gives the widest result. Glancing toward the marker tends to give a
            little less, because the lens image shifts as the eye turns. Each measure says which one was done, and you can
            filter on it.
        </p>

        <h2>Reading the numbers</h2>
        <ul>
            <li><b>Horizontal</b>: from the far left the left eye sees to the far right the right eye sees.</li>
            <li><b>Vertical</b>: from top to bottom, for the eye that sees more.</li>
            <li><b>Overlap</b>: the part both eyes see at once. That's where things look 3D.</li>
            <li>
                <b>Width and height of each eye</b>: VR Headset Picker measures each eye from the centre of that eye's picture,
                not from straight ahead, so it also gives each eye's own width and height. Its horizontal adds up the two eyes'
                outer edges. On headsets that angle each eye's picture outward, like some Pimax models, the real horizontal is a
                few degrees wider than that.
            </li>
        </ul>

        <h2>What the headset draws</h2>
        <p>
            Every headset draws a picture for each eye, and how far that picture reaches is its rendered field of view. That's
            the ceiling, the most anyone can see with that headset and its settings. A measure shows how much of it a real
            face actually gets.
        </p>
        <ul>
            <li>
                <b>FOV Atlas</b> reads it while you measure, so each measure comes with its own headset's rendered field of view.
                The radar shows it as a dotted outline around each eye's picture.
            </li>
            <li>
                <b>VR Headset Picker</b> links carry it too: Compare shows each eye's measured width and height next to that
                eye's rendered ones, and the rendered horizontal and overlap exactly as the link gives them.
            </li>
            <li><b>WIMFOV and TestHMD</b> results don't include it.</li>
        </ul>
        <p>
            For each headset model, FOV Atlas also averages the rendered field of view of its FOV Atlas measures without
            driver tuning. FOV Atlas, VR Headset Picker and TestHMD take their angles the same way as hmdq, so their measures
            show this average as a reference: a dotted outline on the radar, optional columns on Compare, and a section on
            each headset page. WIMFOV takes its angles its own way, so it doesn't show it. When headsets of one model draw
            noticeably different pictures, the headset page says by how much.
        </p>

        <h2>Driver tuning</h2>
        <p>
            Driver tuning changes how much the headset draws, and so its rendered field of view. It doesn't change how the
            headset fits your face: only the face itself, the facial interface and its cushion change how close your eyes
            sit to the lenses.
        </p>

        <h2>Why the face matters</h2>
        <p>
            Deep-set eyes sit further from the lenses and see less. That's why each measure comes with two simple questions
            about the face, so you can look at measures from people whose headset probably fits them the way it fits you.
        </p>
        <ul class="face-fit">
            <li
                v-for="eyeDepth in eyeDepths"
                :key="eyeDepth"
            >
                <FaceFitDrawing
                    feature="eye-depth"
                    :value="eyeDepth"
                />
                <b>{{ labels.eyeDepths[eyeDepth] }}</b>
                <span class="small muted">{{ labels.eyeDepthHints[eyeDepth] }}</span>
            </li>
        </ul>

        <h2>Publishing a measure</h2>
        <p>
            Measures are published as GitHub issues, so it takes a free
            <a
                href="https://github.com/signup"
                target="_blank"
                rel="noopener noreferrer"
            >GitHub account</a>. Your
            GitHub name is shown next to your measure, and a <code>/withdraw</code> comment on the issue removes it at any
            time. <a :href="routeHref({ page: 'submit', measure: null })">Add a measure</a>.
        </p>
        <p>
            No GitHub account? You can still measure and choose “Compare only”: your measure shows next to the others, marked
            “you”, until you leave or reload the page. Save it as a link, as text or as a file to open it again later. Nothing
            is published.
        </p>

        <section
            ref="credits"
            aria-labelledby="credits-heading"
        >
            <h2 id="credits-heading">
                Credits
            </h2>
            <p>FOV Atlas stands on the work and ideas of others:</p>
            <ul>
                <li>
                    The way FOV Atlas measures is heavily inspired by
                    <a
                        href="https://vrheadsetpicker.com/"
                        target="_blank"
                        rel="noopener noreferrer"
                    >VR Headset Picker</a>'s, a great way of doing it.
                </li>
                <li>
                    Showing a field of view as a radar chart is inspired by
                    <a
                        href="https://boll.itch.io/wimfov"
                        target="_blank"
                        rel="noopener noreferrer"
                    >WIMFOV</a>.
                </li>
                <li>The “what you see” view, how a field of view looks in VR, comes from an idea by Reddit user Heliosurge.</li>
                <li>
                    Its cockpit is the 360° photo
                    <a
                        href="https://commons.wikimedia.org/wiki/File:Eesti_Lennundusmuuseum._H%C3%A4vitaja_F-4C_Phantom_II_kabiin.jpg"
                        target="_blank"
                        rel="noopener noreferrer"
                    >cockpit of an F-4 Phantom II</a>
                    at the Estonian Aviation Museum by Lauri Veerde, from Wikimedia Commons, under
                    <a
                        href="https://creativecommons.org/licenses/by-sa/4.0/"
                        target="_blank"
                        rel="noopener noreferrer"
                    >CC BY-SA 4.0</a>. The site shows it reprojected, and that image is shared under the same licence.
                </li>
                <li>
                    The headset list follows VR Headset Picker's names for each model, so its links can preselect the headset.
                </li>
                <li>
                    The rendered field of view, what a headset draws for each eye, follows the definition of
                    <a
                        href="https://github.com/risa2000/hmdq"
                        target="_blank"
                        rel="noopener noreferrer"
                    >hmdq</a>
                    by Richard Musil.
                </li>
            </ul>
        </section>
    </article>
</template>

<style scoped>
.prose p,
.prose li {
  max-width: 72ch;
}
.face-fit {
  list-style: none;
  padding: 0;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 10px;
  max-width: 72ch;
}
.face-fit li {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 10px;
  background: var(--surface);
}
</style>
