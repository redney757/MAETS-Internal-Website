const CMMC_REQUIREMENT_HEADING_REGEX =
    /\b([A-Z]{2})\.L([123])-(\d+\.\d+\.\d+)\s*[–—-]\s*/g;

const CMMC_REQUIREMENT_CODE_REGEX =
    /\b[A-Z]{2}\.L[123]-\d+\.\d+\.\d+\b/g;

const CMMC_DOMAINS = {
    AC: "Access Control",
    AT: "Awareness and Training",
    AU: "Audit and Accountability",
    CA: "Security Assessment",
    CM: "Configuration Management",
    IA: "Identification and Authentication",
    IR: "Incident Response",
    MA: "Maintenance",
    MP: "Media Protection",
    PE: "Physical Protection",
    PS: "Personnel Security",
    RA: "Risk Assessment",
    SC: "System and Communications Protection",
    SI: "System and Information Integrity"
};

const SECTION_MARKERS = {
    assessmentObjectives: "ASSESSMENT OBJECTIVES",
    assessmentMethods:
        "POTENTIAL ASSESSMENT METHODS AND OBJECTS",
    discussion: "DISCUSSION",
    furtherDiscussion: "FURTHER DISCUSSION",
    keyReferences: "KEY REFERENCES"
};

export function parseCmmcDocument(pages = []) {
    const requirementStarts = findRequirementStarts(pages);

    const requirements = requirementStarts.map(
        (current, index) => {
            const next = requirementStarts[index + 1];

            const fullText = collectRequirementText(
                pages,
                current,
                next
            );

            return parseRequirementContent({
                ...current,
                nextCode: next?.code || null,
                fullText
            });
        }
    );

    const levels = [
        ...new Set(
            requirements.map(
                requirement => requirement.level
            )
        )
    ].sort((left, right) => left - right);

    const domains = [
        ...new Map(
            requirements.map(requirement => [
                requirement.domainCode,
                {
                    code: requirement.domainCode,
                    name: requirement.domainName
                }
            ])
        ).values()
    ];

    return {
        parser: "CMMC",
        pageCount: pages.length,
        levels,
        domains,
        requirementCount: requirements.length,
        requirements,
        warnings:
            requirements.length === 0
                ? [
                    "No CMMC requirements were detected in the document."
                ]
                : []
    };
}

function findRequirementStarts(pages) {
    const starts = [];
    const seenCodes = new Set();

    pages.forEach((page, pageIndex) => {
        const text = page.text || "";
        const upperText = text.toUpperCase();

        const assessmentIndex = upperText.indexOf(
            SECTION_MARKERS.assessmentObjectives
        );

        if (assessmentIndex === -1) {
            return;
        }

        const matches = [
            ...text.matchAll(
                CMMC_REQUIREMENT_HEADING_REGEX
            )
        ].filter(
            match =>
                (match.index ?? 0) < assessmentIndex
        );

        if (matches.length === 0) {
            return;
        }

        const match = matches[matches.length - 1];

        const domainCode = match[1].toUpperCase();
        const level = Number(match[2]);
        const code =
            `${domainCode}.L${level}-${match[3]}`;

        if (seenCodes.has(code)) {
            return;
        }

        seenCodes.add(code);

        starts.push({
            code,
            level,
            domainCode,
            domainName:
                CMMC_DOMAINS[domainCode] ||
                "Unknown Domain",
            pageNumber: page.pageNumber,
            pageIndex,
            headingIndex: match.index ?? 0
        });
    });

    return starts;
}

function collectRequirementText(
    pages,
    current,
    next
) {
    const finalPageIndex =
        next?.pageIndex ?? pages.length - 1;

    const chunks = [];

    for (
        let pageIndex = current.pageIndex;
        pageIndex <= finalPageIndex;
        pageIndex += 1
    ) {
        let text = pages[pageIndex]?.text || "";

        if (pageIndex === current.pageIndex) {
            text = text.slice(current.headingIndex);
        }

        if (
            next &&
            pageIndex === next.pageIndex
        ) {
            text = text.slice(0, next.headingIndex);
        }

        chunks.push(cleanPageText(text));

        if (
            next &&
            pageIndex === next.pageIndex
        ) {
            break;
        }
    }

    return chunks
        .join(" ")
        .replace(/\s+/g, " ")
        .trim();
}

function parseRequirementContent({
    code,
    level,
    domainCode,
    domainName,
    pageNumber,
    nextCode,
    fullText
}) {
    const indices = getSectionIndices(fullText);

    const headingAndStatement = getSection(
        fullText,
        0,
        indices.assessmentObjectives
    );

    const {
        title,
        statement
    } = parseTitleAndStatement(
        code,
        headingAndStatement
    );

    const assessmentObjectivesText = getSection(
        fullText,
        afterMarker(
            indices.assessmentObjectives,
            SECTION_MARKERS.assessmentObjectives
        ),
        indices.assessmentMethods
    );

    const assessmentMethodsRaw = getSection(
        fullText,
        afterMarker(
            indices.assessmentMethods,
            SECTION_MARKERS.assessmentMethods
        ),
        indices.discussion
    );

    const discussionRaw = getSection(
        fullText,
        afterMarker(
            indices.discussion,
            SECTION_MARKERS.discussion
        ),
        indices.furtherDiscussion
    );

    const furtherDiscussionRaw = getSection(
        fullText,
        afterMarker(
            indices.furtherDiscussion,
            SECTION_MARKERS.furtherDiscussion
        ),
        indices.keyReferences
    );

    const keyReferencesRaw = getSection(
        fullText,
        afterMarker(
            indices.keyReferences,
            SECTION_MARKERS.keyReferences
        ),
        fullText.length
    );

    const cleanedMethods =
        cleanRequirementSection(
            assessmentMethodsRaw,
            code,
            nextCode
        );

    const cleanedDiscussion =
        cleanRequirementSection(
            discussionRaw,
            code,
            nextCode
        );

    const cleanedFurtherDiscussion =
        cleanRequirementSection(
            furtherDiscussionRaw,
            code,
            nextCode
        );

    const {
        furtherDiscussion,
        examples,
        assessmentConsiderations
    } = splitFurtherDiscussion(
        cleanedFurtherDiscussion
    );

    return {
        code,
        level,
        domainCode,
        domainName,
        pageNumber,
        title,
        statement,
        assessmentObjectives:
            parseAssessmentObjectives(
                assessmentObjectivesText
            ),
        assessmentMethods: cleanedMethods,
        discussion: cleanedDiscussion,
        furtherDiscussion,
        examples,
        assessmentConsiderations,
        keyReferences: parseKeyReferences(
            keyReferencesRaw,
            nextCode
        ),
        rawText: fullText
    };
}

function getSectionIndices(value) {
    const upperValue = value.toUpperCase();

    const assessmentObjectives =
        upperValue.indexOf(
            SECTION_MARKERS.assessmentObjectives
        );

    const assessmentMethods =
        upperValue.indexOf(
            SECTION_MARKERS.assessmentMethods,
            Math.max(assessmentObjectives, 0)
        );

    const discussion =
        upperValue.indexOf(
            SECTION_MARKERS.discussion,
            Math.max(assessmentMethods, 0) +
                SECTION_MARKERS.assessmentMethods.length
        );

    const furtherDiscussion =
        upperValue.indexOf(
            SECTION_MARKERS.furtherDiscussion,
            Math.max(discussion, 0)
        );

    const keyReferences =
        upperValue.indexOf(
            SECTION_MARKERS.keyReferences,
            Math.max(furtherDiscussion, 0)
        );

    return {
        assessmentObjectives,
        assessmentMethods,
        discussion,
        furtherDiscussion,
        keyReferences
    };
}

function parseTitleAndStatement(code, value) {
    const cleaned = value
        .replace(code, "")
        .replace(/^[\s–—-]+/, "")
        .replace(/\s+/g, " ")
        .trim();

    if (!cleaned) {
        return {
            title: null,
            statement: null
        };
    }

    const words = cleaned.split(" ");

    const statementStart = words.findIndex(
        word => /[a-z]/.test(word)
    );

    if (statementStart === -1) {
        return {
            title: cleaned,
            statement: null
        };
    }

    return {
        title:
            words
                .slice(0, statementStart)
                .join(" ")
                .trim() || null,

        statement:
            words
                .slice(statementStart)
                .join(" ")
                .trim() || null
    };
}

function parseAssessmentObjectives(value) {
    if (!value) {
        return [];
    }

    const cleaned = cleanRequirementSection(
        value,
        null,
        null
    ).replace(/^Determine if:\s*/i, "");

    const objectives = [];
    const objectiveRegex =
        /\[([a-z])\]\s*(.*?)(?=\s*\[[a-z]\]\s*|$)/gi;

    for (
        const match of cleaned.matchAll(
            objectiveRegex
        )
    ) {
        const text = normalizeText(
            match[2]
        ).replace(/[;.]\s*$/, "");

        if (!text) {
            continue;
        }

        objectives.push({
            identifier:
                match[1].toLowerCase(),
            text
        });
    }

    return objectives;
}

function cleanRequirementSection(
    value,
    currentCode,
    nextCode
) {
    let cleaned = normalizeText(value);

    if (!cleaned) {
        return "";
    }

    cleaned = removeFootnotes(cleaned);
    cleaned = removeRepeatedRequirementHeadings(
        cleaned,
        currentCode,
        nextCode
    );

    return normalizeText(cleaned);
}

function removeFootnotes(value) {
    return value
        .replace(
            /\b\d+\s+NIST SP 800-171A,\s*p{1,2}\.\s*\d+(?:-\d+)?\./gi,
            " "
        )
        .replace(
            /\b\d+\s+NIST SP 800-171 Rev\.?\s*2,\s*p{1,2}\.\s*\d+(?:-\d+)?\./gi,
            " "
        )
        .replace(
            /\b\d+\s+NIST SP 800-171 Rev\.?\s*2,\s*pp\.\s*\d+(?:-\d+)?\./gi,
            " "
        )
        .replace(
            /\b\d+\s+NIST SP 800-171A,\s*pp\.\s*\d+(?:-\d+)?\./gi,
            " "
        );
}

function removeRepeatedRequirementHeadings(
    value,
    currentCode,
    nextCode
) {
    let cleaned = value;

    if (currentCode) {
        const escapedCurrent =
            escapeRegExp(currentCode);

        cleaned = cleaned.replace(
            new RegExp(
                `${escapedCurrent}\\s*[–—-]\\s*[^.?!]+?(?=(?:[A-Z][a-z]|$))`,
                "g"
            ),
            " "
        );
    }

    if (nextCode) {
        const escapedNext =
            escapeRegExp(nextCode);

        cleaned = cleaned.replace(
            new RegExp(
                `${escapedNext}\\s*[–—-]\\s*.*$`,
                "i"
            ),
            " "
        );
    }

    return cleaned;
}

function splitFurtherDiscussion(value) {
    const exampleMatch =
        value.match(/\bExample(?:\s+\d+)?\b/i);

    const considerationsMatch =
        value.match(
            /\bPotential Assessment Considerations\b/i
        );

    let furtherDiscussionEnd = value.length;

    if (exampleMatch?.index != null) {
        furtherDiscussionEnd =
            Math.min(
                furtherDiscussionEnd,
                exampleMatch.index
            );
    }

    if (considerationsMatch?.index != null) {
        furtherDiscussionEnd =
            Math.min(
                furtherDiscussionEnd,
                considerationsMatch.index
            );
    }

    const furtherDiscussion = normalizeText(
        value.slice(0, furtherDiscussionEnd)
    );

    const exampleStart =
        exampleMatch?.index ?? -1;

    const considerationStart =
        considerationsMatch?.index ?? -1;

    let examplesText = "";

    if (exampleStart >= 0) {
        const exampleEnd =
            considerationStart >= 0
                ? considerationStart
                : value.length;

        examplesText = value.slice(
            exampleStart,
            exampleEnd
        );
    }

    const considerationsText =
        considerationStart >= 0
            ? value.slice(
                considerationStart +
                    considerationsMatch[0].length
            )
            : "";

    return {
        furtherDiscussion,
        examples: parseExamples(examplesText),
        assessmentConsiderations:
            parseBulletItems(
                considerationsText
            )
    };
}

function parseExamples(value) {
    const cleaned = normalizeText(value);

    if (!cleaned) {
        return [];
    }

    const matches = [
        ...cleaned.matchAll(
            /\bExample(?:\s+(\d+))?\s+(.*?)(?=\bExample(?:\s+\d+)?\s+|$)/gi
        )
    ];

    if (matches.length === 0) {
        return [];
    }

    return matches
        .map((match, index) => ({
            number:
                match[1]
                    ? Number(match[1])
                    : index + 1,
            text: normalizeText(match[2])
        }))
        .filter(example => example.text);
}

function parseBulletItems(value) {
    const cleaned = normalizeText(value);

    if (!cleaned) {
        return [];
    }

    return cleaned
        .split(/[•●▪]/)
        .map(normalizeText)
        .filter(Boolean);
}

function parseKeyReferences(
    value,
    nextCode
) {
    let cleaned = normalizeText(value);

    if (!cleaned) {
        return [];
    }

    if (nextCode) {
        const nextIndex =
            cleaned.indexOf(nextCode);

        if (nextIndex >= 0) {
            cleaned = cleaned.slice(0, nextIndex);
        }
    }

    cleaned = removeFootnotes(cleaned);

    const references = cleaned
        .split(/[•●▪]/)
        .map(normalizeText)
        .filter(
            reference =>
                reference &&
                reference !== "•" &&
                !CMMC_REQUIREMENT_CODE_REGEX.test(
                    reference
                )
        );

    CMMC_REQUIREMENT_CODE_REGEX.lastIndex = 0;

    if (references.length > 0) {
        return references;
    }

    return cleaned
        .split(
            /(?=(?:NIST|FAR|DFARS|CMMC)\s)/i
        )
        .map(normalizeText)
        .filter(Boolean);
}

function cleanPageText(value) {
    return value
        .replace(
            /CMMC Assessment Guide\s*[–—-]\s*Level 2\s*\|\s*Version\s+\d+(?:\.\d+)*\s+\d+/gi,
            " "
        )
        .replace(
            /CMMC Assessment Guide\s*[–—-]\s*Level 2/gi,
            " "
        )
        .replace(/\s+/g, " ")
        .trim();
}

function normalizeText(value) {
    return String(value || "")
        .replace(
            /\[NIST SP 800-171(?:A| REV\.?\s*2)?\]\s*/gi,
            ""
        )
        .replace(/\s+([,.;:!?])/g, "$1")
        .replace(/\s+/g, " ")
        .trim();
}

function afterMarker(index, marker) {
    return index === -1
        ? -1
        : index + marker.length;
}

function getSection(value, start, end) {
    if (start === -1) {
        return "";
    }

    const safeEnd =
        end === -1
            ? value.length
            : end;

    if (safeEnd < start) {
        return "";
    }

    return normalizeText(
        value.slice(start, safeEnd)
    );
}

function escapeRegExp(value) {
    return String(value).replace(
        /[.*+?^${}()|[\]\\]/g,
        "\\$&"
    );
}
