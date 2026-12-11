CXX ?= g++
CXXFLAGS ?= -std=c++17 -O2 -Wall -Wextra -Iinclude

all: bin/cms_patterns_engine bin/test_patterns

bin:
	mkdir -p bin

bin/cms_patterns_engine: src/engine_cli.cpp include/*.hpp | bin
	$(CXX) $(CXXFLAGS) src/engine_cli.cpp -o bin/cms_patterns_engine

bin/test_patterns: tests/test_patterns.cpp include/*.hpp | bin
	$(CXX) $(CXXFLAGS) tests/test_patterns.cpp -o bin/test_patterns

test: bin/test_patterns
	./bin/test_patterns
