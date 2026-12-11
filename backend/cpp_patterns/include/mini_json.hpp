#pragma once

#include "exceptions.hpp"

#include <cctype>
#include <cstdint>
#include <iomanip>
#include <map>
#include <sstream>
#include <string>
#include <variant>
#include <vector>

namespace mini_json {

struct Value;
using Array = std::vector<Value>;
using Object = std::map<std::string, Value>;


struct Value {
    using Variant = std::variant<std::nullptr_t, bool, int64_t, double, std::string, Array, Object>;
    Variant data;

    Value() : data(nullptr) {}
    Value(std::nullptr_t) : data(nullptr) {}
    Value(bool b) : data(b) {}
    Value(int i) : data(static_cast<int64_t>(i)) {}
    Value(int64_t i) : data(i) {}
    Value(double d) : data(d) {}
    Value(const char* s) : data(std::string(s ? s : "")) {}
    Value(std::string s) : data(std::move(s)) {}
    Value(Array arr) : data(std::move(arr)) {}
    Value(Object obj) : data(std::move(obj)) {}

    bool isNull() const { return std::holds_alternative<std::nullptr_t>(data); }
    bool isBool() const { return std::holds_alternative<bool>(data); }
    bool isInt() const { return std::holds_alternative<int64_t>(data); }
    bool isDouble() const { return std::holds_alternative<double>(data); }
    bool isString() const { return std::holds_alternative<std::string>(data); }
    bool isArray() const { return std::holds_alternative<Array>(data); }
    bool isObject() const { return std::holds_alternative<Object>(data); }

    bool asBool(bool fallback = false) const {
        return isBool() ? std::get<bool>(data) : fallback;
    }

    int64_t asInt(int64_t fallback = 0) const {
        if (isInt()) return std::get<int64_t>(data);
        if (isDouble()) return static_cast<int64_t>(std::get<double>(data));
        return fallback;
    }

    std::string asString(const std::string& fallback = "") const {
        return isString() ? std::get<std::string>(data) : fallback;
    }

    const Array& asArray() const {
        static const Array empty{};
        return isArray() ? std::get<Array>(data) : empty;
    }

    const Object& asObject() const {
        static const Object empty{};
        return isObject() ? std::get<Object>(data) : empty;
    }
};

class Parser {
public:
    explicit Parser(const std::string& input) : src_(input), pos_(0) {}

    Value parseRoot() {
        skipWs();
        Value val = parseValue();
        skipWs();
        if (pos_ != src_.size()) {
            throw club_cms::ValidationException("Malformed JSON: trailing characters.");
        }
        return val;
    }

private:
    const std::string& src_;
    size_t pos_;

    void skipWs() {
        while (pos_ < src_.size() && std::isspace(static_cast<unsigned char>(src_[pos_]))) {
            ++pos_;
        }
    }

    char peek() const { return pos_ < src_.size() ? src_[pos_] : '\0'; }

    char get() {
        if (pos_ >= src_.size()) {
            throw club_cms::ValidationException("Malformed JSON: unexpected end of input.");
        }
        return src_[pos_++];
    }

    Value parseValue() {
        skipWs();
        char c = peek();
        if (c == 'n') return parseNull();
        if (c == 't' || c == 'f') return parseBool();
        if (c == '"') return Value(parseString());
        if (c == '[') return parseArray();
        if (c == '{') return parseObject();
        if (c == '-' || std::isdigit(static_cast<unsigned char>(c))) return parseNumber();
        throw club_cms::ValidationException("Malformed JSON: unexpected token.");
    }

    Value parseNull() {
        if (src_.compare(pos_, 4, "null") == 0) {
            pos_ += 4;
            return Value(nullptr);
        }
        throw club_cms::ValidationException("Malformed JSON: invalid null literal.");
    }

    Value parseBool() {
        if (src_.compare(pos_, 4, "true") == 0) {
            pos_ += 4;
            return Value(true);
        }
        if (src_.compare(pos_, 5, "false") == 0) {
            pos_ += 5;
            return Value(false);
        }
        throw club_cms::ValidationException("Malformed JSON: invalid boolean literal.");
    }

    std::string parseString() {
        if (get() != '"') throw club_cms::ValidationException("Malformed JSON string.");
        std::string out;
        while (pos_ < src_.size()) {
            char c = get();
            if (c == '"') return out;
            if (c == '\\') {
                char esc = get();
                switch (esc) {
                    case '"': out.push_back('"'); break;
                    case '\\': out.push_back('\\'); break;
                    case '/': out.push_back('/'); break;
                    case 'b': out.push_back('\b'); break;
                    case 'f': out.push_back('\f'); break;
                    case 'n': out.push_back('\n'); break;
                    case 'r': out.push_back('\r'); break;
                    case 't': out.push_back('\t'); break;
                    case 'u': {
                        if (pos_ + 4 > src_.size()) {
                            throw club_cms::ValidationException("Malformed \\u escape in JSON.");
                        }
                        unsigned int code = 0;
                        std::istringstream hexStream(src_.substr(pos_, 4));
                        hexStream >> std::hex >> code;
                        pos_ += 4;
                        if (code < 0x80) {
                            out.push_back(static_cast<char>(code));
                        } else if (code < 0x800) {
                            out.push_back(static_cast<char>(0xC0 | (code >> 6)));
                            out.push_back(static_cast<char>(0x80 | (code & 0x3F)));
                        } else {
                            out.push_back(static_cast<char>(0xE0 | (code >> 12)));
                            out.push_back(static_cast<char>(0x80 | ((code >> 6) & 0x3F)));
                            out.push_back(static_cast<char>(0x80 | (code & 0x3F)));
                        }
                        break;
                    }
                    default: out.push_back(esc); break;
                }
            } else {
                out.push_back(c);
            }
        }
        throw club_cms::ValidationException("Malformed JSON: unterminated string.");
    }

    Value parseNumber() {
        size_t start = pos_;
        if (peek() == '-') ++pos_;
        bool isFloat = false;
        while (pos_ < src_.size() && std::isdigit(static_cast<unsigned char>(src_[pos_]))) ++pos_;
        if (peek() == '.') {
            isFloat = true;
            ++pos_;
            while (pos_ < src_.size() && std::isdigit(static_cast<unsigned char>(src_[pos_]))) ++pos_;
        }
        if (peek() == 'e' || peek() == 'E') {
            isFloat = true;
            ++pos_;
            if (peek() == '+' || peek() == '-') ++pos_;
            while (pos_ < src_.size() && std::isdigit(static_cast<unsigned char>(src_[pos_]))) ++pos_;
        }
        std::string token = src_.substr(start, pos_ - start);
        try {
            if (isFloat) return Value(std::stod(token));
            return Value(static_cast<int64_t>(std::stoll(token)));
        } catch (...) {
            throw club_cms::ValidationException("Malformed JSON number: " + token);
        }
    }

    Value parseArray() {
        get();  // '['
        Array arr;
        skipWs();
        if (peek() == ']') {
            get();
            return Value(std::move(arr));
        }
        while (true) {
            arr.push_back(parseValue());
            skipWs();
            char next = get();
            if (next == ']') break;
            if (next != ',') throw club_cms::ValidationException("Malformed JSON array.");
        }
        return Value(std::move(arr));
    }

    Value parseObject() {
        get();  // '{'
        Object obj;
        skipWs();
        if (peek() == '}') {
            get();
            return Value(std::move(obj));
        }
        while (true) {
            skipWs();
            std::string key = parseString();
            skipWs();
            if (get() != ':') throw club_cms::ValidationException("Malformed JSON object: expected ':'.");
            obj[key] = parseValue();
            skipWs();
            char next = get();
            if (next == '}') break;
            if (next != ',') throw club_cms::ValidationException("Malformed JSON object: expected ','.");
        }
        return Value(std::move(obj));
    }
};

inline Value parse(const std::string& input) {
    return Parser(input).parseRoot();
}

inline std::string escapeString(const std::string& s) {
    std::ostringstream oss;
    oss << '"';
    for (unsigned char c : s) {
        switch (c) {
            case '"': oss << "\\\""; break;
            case '\\': oss << "\\\\"; break;
            case '\b': oss << "\\b"; break;
            case '\f': oss << "\\f"; break;
            case '\n': oss << "\\n"; break;
            case '\r': oss << "\\r"; break;
            case '\t': oss << "\\t"; break;
            default:
                if (c < 0x20) {
                    oss << "\\u" << std::hex << std::setw(4) << std::setfill('0') << static_cast<int>(c);
                } else {
                    oss << static_cast<char>(c);
                }
        }
    }
    oss << '"';
    return oss.str();
}

inline std::string stringify(const Value& val) {
    if (val.isNull()) return "null";
    if (val.isBool()) return val.asBool() ? "true" : "false";
    if (val.isInt()) return std::to_string(val.asInt());
    if (val.isDouble()) {
        std::ostringstream oss;
        oss << std::get<double>(val.data);
        return oss.str();
    }
    if (val.isString()) return escapeString(val.asString());
    if (val.isArray()) {
        std::ostringstream oss;
        oss << '[';
        const auto& arr = val.asArray();
        for (size_t i = 0; i < arr.size(); ++i) {
            if (i > 0) oss << ',';
            oss << stringify(arr[i]);
        }
        oss << ']';
        return oss.str();
    }
    std::ostringstream oss;
    oss << '{';
    const auto& obj = val.asObject();
    size_t count = 0;
    for (const auto& [k, v] : obj) {
        if (count++ > 0) oss << ',';
        oss << escapeString(k) << ':' << stringify(v);
    }
    oss << '}';
    return oss.str();
}

}  // namespace mini_json
