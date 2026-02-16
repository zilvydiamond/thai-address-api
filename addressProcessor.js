/**
 * Thai Address Processor
 * Extracts zipcode, province, district, subdistrict from free-text Thai addresses
 */

const rawDatabase = require('./raw_database.json');
const provinces = require('./province.json');

class AddressProcessor {
  constructor() {
    this.database = null;
    this.provinces = null;
    this.zipToData = {};
    this.provinceSubdistrictToData = {};
    this.provinceDistrictToData = {};
    this.cache = {};
    this.isInitialized = false;
  }

  initialize() {
    if (this.isInitialized) return;

    this.database = rawDatabase;
    this.provinces = provinces;
    this._buildLookups();
    this.isInitialized = true;
  }

  _buildLookups() {
    this.database.forEach(record => {
      const zipcode = record.zipcode;
      if (!this.zipToData[zipcode]) {
        this.zipToData[zipcode] = [];
      }
      this.zipToData[zipcode].push(record);
    });

    this.database.forEach(record => {
      const key = `${record.province}|${record.tambon}`;
      if (!this.provinceSubdistrictToData[key]) {
        this.provinceSubdistrictToData[key] = {
          district: record.amphoe,
          zipcode: record.zipcode
        };
      }
    });

    this.database.forEach(record => {
      const key = `${record.province}|${record.amphoe}`;
      if (!this.provinceDistrictToData[key]) {
        this.provinceDistrictToData[key] = [];
      }
      this.provinceDistrictToData[key].push({
        subdistrict: record.tambon,
        zipcode: record.zipcode
      });
    });
  }

  extractZipcode(address) {
    if (!address) return null;

    const patterns = [
      /\b(\d{5})\b/g,
      /\s(\d{5})\s/g,
      /\s(\d{5})$/g,
      /^(\d{5})\s/g,
      /[^\d](\d{5})[^\d]/g,
      /(\d{5})/g
    ];

    for (const pattern of patterns) {
      const matches = [...address.matchAll(pattern)];
      if (matches.length > 0) {
        for (const match of matches) {
          const zipcode = match[1];
          const num = parseInt(zipcode);
          if (num >= 10000 && num <= 99999) {
            if (this.zipToData && this.zipToData[zipcode]) {
              return zipcode;
            }
          }
        }
      }
    }

    return null;
  }

  extractProvinceFromAddress(address) {
    if (!address) return null;

    if (this.provinces) {
      for (const province of this.provinces) {
        if (address.includes(province)) {
          return province;
        }
      }
    }

    const patterns = [
      /จังหวัด\s*([^\s,\n]+)/g,
      /จ\.?\s*([^\s,\n]+)/g,
      /จังหวัด([^\s,\n]+)/g,
      /จ\.([^\s,\n]+)/g,
    ];

    for (const pattern of patterns) {
      const matches = [...address.matchAll(pattern)];
      for (const match of matches) {
        const candidate = match[1].trim();
        if (this.provinces.includes(candidate)) {
          return candidate;
        }
      }
    }

    return null;
  }

  getProvinceFromZipcode(zipcode) {
    if (!zipcode || !this.zipToData[zipcode]) {
      return null;
    }

    const provinces = [...new Set(this.zipToData[zipcode].map(record => record.province))];
    if (provinces.length === 1) {
      return provinces[0];
    }

    return null;
  }

  getFuzzyProvince(address) {
    if (!address) return null;

    const fuzzyMappings = {
      'กทม': 'กรุงเทพมหานคร',
      'กรุงเทพ': 'กรุงเทพมหานคร',
      'นม': 'นครราชสีมา',
      'โคราช': 'นครราชสีมา',
      'อุบล': 'อุบลราชธานี',
      'ขอนแก่น': 'ขอนแก่น',
      'เชียงใหม่': 'เชียงใหม่',
      'เชียงราย': 'เชียงราย',
      'ภูเก็ต': 'ภูเก็ต',
      'สงขลา': 'สงขลา',
      'นครสวรรค์': 'นครสวรรค์',
      'บุรีรัมย์': 'บุรีรัมย์',
      'สุรินทร์': 'สุรินทร์',
      'ชลบุรี': 'ชลบุรี',
      'ราชบุรี': 'ราชบุรี',
      'กาญจนบุรี': 'กาญจนบุรี',
      'เพชรบุรี': 'เพชรบุรี',
      'ประจวบคีรีขันธ์': 'ประจวบคีรีขันธ์',
      'สมุทรปราการ': 'สมุทรปราการ',
      'นนทบุรี': 'นนทบุรี',
      'ปทุมธานี': 'ปทุมธานี'
    };

    for (const [abbreviation, fullName] of Object.entries(fuzzyMappings)) {
      if (address.includes(abbreviation)) {
        return fullName;
      }
    }

    for (const province of this.provinces) {
      if (province.length >= 3 && address.includes(province)) {
        return province;
      }
    }

    return null;
  }

  detectProvinceWithFailover(address, hintProvince) {
    if (hintProvince && this.provinces.includes(hintProvince)) {
      return hintProvince;
    }

    const directMatch = this.extractProvinceFromAddress(address);
    if (directMatch) return directMatch;

    const zipcode = this.extractZipcode(address);
    if (zipcode) {
      const zipcodeProvince = this.getProvinceFromZipcode(zipcode);
      if (zipcodeProvince) return zipcodeProvince;
    }

    const fuzzyMatch = this.getFuzzyProvince(address);
    if (fuzzyMatch) return fuzzyMatch;

    if (hintProvince && hintProvince.trim()) {
      return hintProvince.trim();
    }

    return null;
  }

  extractAdministrativeUnits(address) {
    if (!address) return { district: null, subdistrict: null };

    let district = null;
    let subdistrict = null;

    const districtPatterns = [
      /อำเภอ([^\s,\n]+)/g,
      /อ\.([^\s,\n]+)/g,
      /เขต([^\s,\n]+)/g
    ];

    for (const pattern of districtPatterns) {
      const matches = [...address.matchAll(pattern)];
      if (matches.length > 0) {
        district = matches[0][1].trim();
        break;
      }
    }

    const subdistrictPatterns = [
      /ตำบล([^\s,\n]+)/g,
      /ต\.([^\s,\n]+)/g,
      /แขวง([^\s,\n]+)/g
    ];

    for (const pattern of subdistrictPatterns) {
      const matches = [...address.matchAll(pattern)];
      if (matches.length > 0) {
        subdistrict = matches[0][1].trim();
        break;
      }
    }

    return { district, subdistrict };
  }

  parseAddress(address, hintProvince) {
    if (!address || !address.trim()) {
      return null;
    }

    if (!this.isInitialized) {
      this.initialize();
    }

    const cacheKey = `${address}|${hintProvince || ''}`;
    if (this.cache[cacheKey]) {
      return { ...this.cache[cacheKey] };
    }

    const extractedZip = this.extractZipcode(address);
    const extractedProvince = this.detectProvinceWithFailover(address, hintProvince);
    const { district: extractedDistrict, subdistrict: extractedSubdistrict } =
      this.extractAdministrativeUnits(address);

    // Phase 1: Zipcode + province validation
    if (extractedZip && this.zipToData[extractedZip]) {
      const options = this.zipToData[extractedZip];
      const provinceToMatch = extractedProvince || hintProvince;

      if (provinceToMatch) {
        const matching = options.filter(opt =>
          opt.province.toLowerCase() === provinceToMatch.toLowerCase()
        );

        if (matching.length > 0) {
          const chosen = matching[0];
          const result = {
            zipcode: extractedZip,
            province: provinceToMatch,
            district: extractedDistrict || chosen.amphoe,
            subdistrict: extractedSubdistrict || ''
          };
          this.cache[cacheKey] = { ...result };
          return result;
        }
      }
    }

    // Phase 2: Subdistrict + province lookup
    const workingProvince = extractedProvince || hintProvince;
    if (workingProvince && extractedSubdistrict) {
      const key = `${workingProvince}|${extractedSubdistrict}`;
      if (this.provinceSubdistrictToData[key]) {
        const data = this.provinceSubdistrictToData[key];
        const result = {
          zipcode: data.zipcode,
          province: workingProvince,
          district: data.district,
          subdistrict: extractedSubdistrict
        };
        this.cache[cacheKey] = { ...result };
        return result;
      }
    }

    // Phase 3: District + province lookup
    if (workingProvince && extractedDistrict) {
      const key = `${workingProvince}|${extractedDistrict}`;
      if (this.provinceDistrictToData[key]) {
        const options = this.provinceDistrictToData[key];
        if (options.length >= 1) {
          const result = {
            zipcode: options[0].zipcode,
            province: workingProvince,
            district: extractedDistrict,
            subdistrict: extractedSubdistrict || ''
          };
          this.cache[cacheKey] = { ...result };
          return result;
        }
      }
    }

    // Partial result with whatever we found
    const result = {
      zipcode: extractedZip || '',
      province: workingProvince || '',
      district: extractedDistrict || '',
      subdistrict: extractedSubdistrict || ''
    };
    this.cache[cacheKey] = { ...result };
    return result;
  }
}

module.exports = new AddressProcessor();
