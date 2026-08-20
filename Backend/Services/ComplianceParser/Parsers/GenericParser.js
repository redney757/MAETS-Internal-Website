export function parseGenericDocument(pages = []) {
    return {
        parser: "GENERIC",
        pageCount: pages.length,
        requirementCount: 0,
        requirements: [],
        sections: [],
        warnings: [
            "The document was extracted successfully, but no supported framework structure was identified."
        ],
        pages: pages.map(page => ({
            pageNumber: page.pageNumber,
            text: page.text
        }))
    };
}
