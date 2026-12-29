import { describe, it, expect } from "vitest";
import { extractLocation } from "../src/helpers/location.js";

describe('extractLocation', () => {

    describe('image', () => {
        it('returns latitude and longitude from exif', () => {
            const result = extractLocation({latitude: 47.5, longitude: 9.2}, 'image');
            expect(result).toEqual({latitude: 47.5, longitude: 9.2});
        });

        it('returns no location when metadata is null', () => {
            const result = extractLocation(null, 'image');
            expect(result).toEqual({latitude: null, longitude: null});
        });

        it('returns no location for 0,0', () => {
            const result = extractLocation({latitude: 0, longitude: 0}, 'image');
            expect(result).toEqual({latitude: null, longitude: null});
        });
        it('returns no location when out of range', () => {
            const result1 = extractLocation({latitude: 45, longitude: 181}, 'image');
            expect(result1).toEqual({latitude: null, longitude: null});
            const result2 = extractLocation({latitude: 91, longitude: 45}, 'image');
            expect(result2).toEqual({latitude: null, longitude: null});
        });
    });

    describe('video', () => {
        it('parses the apple ISO 6709 tag', () => {
            const result = extractLocation({format: {tags: {"com.apple.quicktime.location.ISO6709": '+45.5000+009.2000+120.0/'}}}, 'video');
            expect(result).toEqual({latitude: 45.5, longitude: 9.2});
        });

        it('parses a negative longitude', () => {
            const result = extractLocation({format: {tags: {"com.apple.quicktime.location.ISO6709": '+45.5000-033.9000+120.0/'}}}, 'video');
            expect(result).toEqual({latitude: 45.5, longitude: -33.9});
        });

        it('parses a value without decimals', () => {
            const result = extractLocation({format: {tags: {"com.apple.quicktime.location.ISO6709": '+45+009/'}}}, 'video');
            expect(result).toEqual({latitude: 45, longitude: 9});
        });

        it("skips keys that do not contain 'location' keyword", () => {
            const result = extractLocation({format: {tags: {"com.apple.quicktime.ISO6709": '+45.0000+009.0000+120.0/'}}}, 'video');
            expect(result).toEqual({latitude: null, longitude: null});
        });

        it('matches only location keys that are ISO 6709', () => {
            const result = extractLocation({
                format: {
                    tags: { 
                        "com.apple.quicktime.location.accuracy.horizontal": '4.7',
                        "com.apple.quicktime.location.ISO6709": '+45.5000+009.2000+120.0/'
                    }
                }}, 'video');
            expect(result).toEqual({latitude: 45.5, longitude: 9.2});
        });

        it('returns no location without tags', () => {
            const result = extractLocation({format: {"com.apple.quicktime.location.ISO6709": '+45.5000+009.2000+120.0/'}}, 'video');
            expect(result).toEqual({latitude: null, longitude: null});
        });
    });

    describe('other', () => {
        it('returns no location for other item types', () => {
            const result = extractLocation({format: {tags: {"com.apple.quicktime.location.ISO6709": '+45.5000+009.2000+120.0/'}}}, 'folder');
            expect(result).toEqual({latitude: null, longitude: null});
        });
    })
});